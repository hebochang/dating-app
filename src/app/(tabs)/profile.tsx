import { Image } from 'expo-image';
import { Link } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  normalizeProfile,
  photoLimit,
  profileCompleteness,
  promptCount,
  tagLimit,
  verificationItems,
  type CompletenessModule,
} from '@/dating/completeness';
import { type Gender, type MarriedStatus, type Profile, type Prompt, type VerificationId } from '@/dating/data';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useDating } from '@/dating/state';
import { AccountError } from '@/auth/api';
import { useAuth } from '@/auth/session';
import { apiMessage, getProfile, updateProfile, type ProfileInput } from '@/dating/api';
import { useFocusedLoad } from '@/dating/use-focused-load';

type Draft = {
  name: string;
  age: string;
  city: string;
  occupation: string;
  hometown: string;
  married: MarriedStatus | '';
  goal: string;
  bio: string;
  interests: string[];
  tag: string;
  photos: string[];
  verifications: Record<VerificationId, boolean>;
  prompts: Prompt[];
  wechatEnabled: boolean;
  wechat: string;
  gender: Gender;
};

const goals = ['认真恋爱', '以结婚为目的', '先认识看看'];

function draftFromProfile(profile: Profile): Draft {
  const current = normalizeProfile(profile);
  return {
    name: current.name,
    age: String(current.age || ''),
    city: current.city,
    occupation: current.occupation,
    hometown: current.hometown ?? '',
    married: current.married ?? '',
    goal: current.goal ?? '',
    bio: current.bio,
    interests: current.interests,
    tag: '',
    photos: current.photos ?? [],
    verifications: current.verifications ?? { identity: false, education: false, avatar: false, marriage: false },
    prompts: current.prompts ?? [],
    wechatEnabled: Boolean(current.wechat),
    wechat: current.wechat ?? '',
    gender: current.gender,
  };
}

function profileFromDraft(draft: Draft): Profile {
  const age = Number(draft.age.trim().normalize('NFKC'));
  return normalizeProfile({
    name: draft.name.trim(),
    age: Number.isFinite(age) ? age : 0,
    city: draft.city.trim(),
    occupation: draft.occupation.trim(),
    hometown: draft.hometown.trim(),
    married: draft.married || undefined,
    goal: draft.goal.trim(),
    bio: draft.bio.trim(),
    interests: draft.interests,
    photos: draft.photos,
    verifications: draft.verifications,
    prompts: draft.prompts,
    wechat: draft.wechatEnabled ? draft.wechat.trim() : '',
    gender: draft.gender,
  });
}

export default function ProfileScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { profile, ready, saveProfile } = useDating();
  const { session, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pendingSave = useRef<{ body: string; key: string; version: string; input: ProfileInput } | null>(null);
  const saveInFlight = useRef(false);
  const loadPublicProfile = useCallback(() => session ? getProfile(session) : Promise.resolve(null), [session]);
  const publicProfile = useFocusedLoad(loadPublicProfile);

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError('');
    try {
      await signOut();
    } catch {
      setSignOutError('退出失败，请再试一次。');
    } finally {
      setSigningOut(false);
    }
  }

  function startEditing() {
    setDraft(draftFromProfile(displayedProfile));
    setError('');
  }

  function finishEditing() {
    Keyboard.dismiss();
    setDraft(null);
    setError('');
  }

  function chooseGender(gender: Gender) {
    saveProfile({ ...profile, gender });
    if (draft) updateDraft({ gender });
  }

  function updateDraft(patch: Partial<Draft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setError('');
  }

  function addTag() {
    if (!draft) return;
    const tag = draft.tag.trim();
    if (!tag) return;
    if (draft.interests.includes(tag)) {
      setError('这个标签已经有了。');
      return;
    }
    if (draft.interests.length >= tagLimit) {
      setError(`标签最多 ${tagLimit} 个。`);
      return;
    }
    updateDraft({ interests: [...draft.interests, tag], tag: '' });
  }

  async function addPhoto() {
    if (!draft || draft.photos.length >= photoLimit) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('需要相册权限才能上传照片。');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.4,
      base64: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    // shortcut: base64 in AsyncStorage can exceed the device limit with 6 large photos, store files if uploads fail to persist.
    const uri = asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : asset.uri;
    updateDraft({ photos: [...draft.photos, uri].slice(0, photoLimit) });
  }

  async function save() {
    if (!draft || !session || saveInFlight.current) return;
    const next = profileFromDraft(draft);
    if (!next.name) {
      setError('请输入昵称。');
      return;
    }
    if (!Number.isInteger(next.age) || next.age < 18 || next.age > 120) {
      setError('请输入 18 至 120 岁的有效年龄。');
      return;
    }
    if (!next.city) {
      setError('请输入居住地。');
      return;
    }
    saveInFlight.current = true;
    setSaving(true);
    try {
      const input: ProfileInput = {
        displayName: next.name,
        age: next.age,
        city: next.city,
        occupation: next.occupation,
        bio: next.bio,
        interests: next.interests,
      };
      const body = JSON.stringify(input);
      if (pendingSave.current?.body !== body) {
        const current = publicProfile.data === undefined || publicProfile.error
          ? await getProfile(session)
          : publicProfile.data;
        input.avatarObjectKey = current?.profile.avatarObjectKey;
        pendingSave.current = { body, key: randomUUID(), version: current?.version ?? '0', input };
      }
      const attempt = pendingSave.current;
      const saved = await updateProfile(session, attempt.input, attempt.version, attempt.key);
      pendingSave.current = null;
      saveProfile(next);
      publicProfile.setData(saved);
      publicProfile.refresh();
      finishEditing();
    } catch (error) {
      if (error instanceof AccountError && error.status >= 400 && error.status < 500 && error.status !== 429) {
        pendingSave.current = null;
        if (error.status === 409) publicProfile.refresh();
      }
      setError(apiMessage(error));
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  const remote = publicProfile.data?.profile;
  const displayedProfile = remote ? {
    ...profile,
    name: remote.displayName ?? '',
    age: remote.age ?? 0,
    city: remote.city ?? '',
    occupation: remote.occupation ?? '',
    bio: remote.bio ?? '',
    interests: remote.interests ?? [],
  } : profile;
  const score = profileCompleteness(draft ? profileFromDraft(draft) : displayedProfile);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{draft ? '编辑资料' : '我的'}</Text>
          {ready && (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={draft ? finishEditing : startEditing}
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
              {!draft && <Icon name="edit" color={colors.accent} size={16} />}
              <Text style={styles.headerButtonText}>{draft ? '取消' : '编辑资料'}</Text>
            </Pressable>
          )}
        </View>
        {ready && (
          <View style={styles.genderRow}>
            <Text style={styles.genderLabel}>配色</Text>
            {(['女', '男'] as const).map((gender) => {
              const selected = (draft?.gender ?? profile.gender) === gender;
              return (
                <Pressable
                  key={gender}
                  accessibilityRole="button"
                  accessibilityLabel={gender === '女' ? '女性粉色' : '男性蓝色'}
                  accessibilityState={{ selected }}
                  onPress={() => chooseGender(gender)}
                  style={[styles.chip, selected && styles.chipSelected]}>
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{gender}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {!ready ? (
          <View style={styles.loading}>
            <ActivityIndicator accessibilityLabel="正在读取资料" color={colors.accent} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {!draft && <LikesLinks />}
            <ScoreCard score={score} />
            {draft ? (
              <View style={styles.form}>
                <Field label="昵称" value={draft.name} onChangeText={(name) => updateDraft({ name })} maxLength={24} />
                <Section title="照片" detail={`${draft.photos.length}/${photoLimit}`}>
                  <View style={styles.photoGrid}>
                    {Array.from({ length: photoLimit }, (_, index) => {
                      const uri = draft.photos[index];
                      const canAdd = !uri && index === draft.photos.length;
                      return (
                        <View key={index} style={styles.photoSlot}>
                          {uri ? (
                            <>
                              <Image source={{ uri }} contentFit="cover" style={styles.photo} accessibilityLabel={`照片 ${index + 1}`} />
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`移除照片 ${index + 1}`}
                                onPress={() => updateDraft({ photos: draft.photos.filter((_, photoIndex) => photoIndex !== index) })}
                                style={styles.photoRemove}>
                                <Icon name="skip" size={14} color={colors.white} />
                              </Pressable>
                            </>
                          ) : canAdd ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="上传照片"
                              onPress={addPhoto}
                              style={styles.photoAdd}>
                              <Text style={styles.photoAddText}>上传</Text>
                            </Pressable>
                          ) : (
                            <View style={styles.photoAdd} />
                          )}
                        </View>
                      );
                    })}
                  </View>
                </Section>
                <Section title="标签" detail={`${draft.interests.length}/${tagLimit}`}>
                  <View style={styles.tags}>
                    {draft.interests.map((interest) => (
                      <Pressable
                        key={interest}
                        accessibilityRole="button"
                        accessibilityLabel={`移除标签${interest}`}
                        onPress={() => updateDraft({ interests: draft.interests.filter((item) => item !== interest) })}
                        style={styles.tag}>
                        <Text style={styles.tagText}>{interest} ×</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.tagRow}>
                    <TextInput
                      accessibilityLabel="新标签"
                      value={draft.tag}
                      onChangeText={(tag) => updateDraft({ tag })}
                      onSubmitEditing={addTag}
                      placeholder="输入后添加"
                      placeholderTextColor={colors.muted}
                      maxLength={12}
                      style={[styles.input, styles.tagInput]}
                    />
                    <Pressable accessibilityRole="button" onPress={addTag} style={styles.addButton}>
                      <Text style={styles.addText}>添加</Text>
                    </Pressable>
                  </View>
                </Section>
                <Section title="四重认证" detail="演示只记在这台设备上">
                  {verificationItems.map((item) => {
                    const done = draft.verifications[item.id];
                    return (
                      <View key={item.id} style={styles.choiceRow}>
                        <Text style={styles.choiceLabel}>{item.label}</Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => updateDraft({ verifications: { ...draft.verifications, [item.id]: !done } })}
                          style={[styles.mark, done && styles.markDone]}>
                          <Text style={[styles.markText, done && styles.markTextDone]}>{done ? '已认证' : '标记完成'}</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </Section>
                <Section title="基础资料">
                  <View style={styles.fieldsRow}>
                    <Field label="年龄" narrow inputMode="numeric" value={draft.age} onChangeText={(age) => updateDraft({ age })} maxLength={3} />
                    <Field label="居住地" value={draft.city} onChangeText={(city) => updateDraft({ city })} maxLength={30} />
                  </View>
                  <View style={styles.fieldsRow}>
                    <Field label="工作" value={draft.occupation} onChangeText={(occupation) => updateDraft({ occupation })} maxLength={40} />
                    <Field label="哪里人" value={draft.hometown} onChangeText={(hometown) => updateDraft({ hometown })} maxLength={30} />
                  </View>
                  <Text style={styles.fieldLabel}>是否已婚</Text>
                  <View style={styles.chips}>
                    {(['未婚', '已婚'] as const).map((status) => (
                      <Pressable
                        key={status}
                        accessibilityRole="button"
                        onPress={() => updateDraft({ married: draft.married === status ? '' : status })}
                        style={[styles.chip, draft.married === status && styles.chipSelected]}>
                        <Text style={[styles.chipText, draft.married === status && styles.chipTextSelected]}>{status}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.fieldLabel}>脱单目标</Text>
                  <View style={styles.chips}>
                    {goals.map((goal) => (
                      <Pressable
                        key={goal}
                        accessibilityRole="button"
                        onPress={() => updateDraft({ goal: draft.goal === goal ? '' : goal })}
                        style={[styles.chip, draft.goal === goal && styles.chipSelected]}>
                        <Text style={[styles.chipText, draft.goal === goal && styles.chipTextSelected]}>{goal}</Text>
                      </Pressable>
                    ))}
                  </View>
                </Section>
                <Section title="自我介绍">
                  <Field label="关于我" value={draft.bio} onChangeText={(bio) => updateDraft({ bio })} maxLength={200} multiline />
                </Section>
                <Section title="个性问答" detail={`${promptCount} 个，问题和回答都要写`}>
                  {draft.prompts.map((prompt, index) => (
                    <View key={index} style={styles.prompt}>
                      <Field
                        label={`问题 ${index + 1}`}
                        value={prompt.question}
                        onChangeText={(question) => updateDraft({ prompts: draft.prompts.map((item, itemIndex) => itemIndex === index ? { ...item, question } : item) })}
                        maxLength={30}
                      />
                      <Field
                        label={`回答 ${index + 1}`}
                        value={prompt.answer}
                        onChangeText={(answer) => updateDraft({ prompts: draft.prompts.map((item, itemIndex) => itemIndex === index ? { ...item, answer } : item) })}
                        maxLength={80}
                      />
                    </View>
                  ))}
                </Section>
                <Section title="微信号" detail="可选，不计入完善度">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={draft.wechatEnabled ? '关闭微信号' : '设置微信号'}
                    onPress={() => updateDraft({ wechatEnabled: !draft.wechatEnabled })}
                    style={styles.choiceRow}>
                    <Text style={styles.choiceLabel}>{draft.wechatEnabled ? '已选择设置' : '不设置'}</Text>
                    <Text style={styles.markText}>{draft.wechatEnabled ? '关闭' : '设置'}</Text>
                  </Pressable>
                  {draft.wechatEnabled && (
                    <Field label="微信号" value={draft.wechat} onChangeText={(wechat) => updateDraft({ wechat })} maxLength={30} />
                  )}
                </Section>
                {error ? <Text accessibilityLiveRegion="polite" role="alert" style={styles.error}>{error}</Text> : null}
                <Pressable accessibilityRole="button" disabled={saving} onPress={save}
                  style={({ pressed }) => [styles.saveButton, (pressed || saving) && styles.pressed]}>
                  <Text style={styles.saveText}>{saving ? '正在保存…' : '保存资料'}</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <ProfileSummary profile={normalizeProfile(displayedProfile)} />
                {publicProfile.data === null ? (
                  <Text style={styles.error}>编辑并保存公开资料后，其他用户可以找到你。</Text>
                ) : null}
                <View style={styles.sectionCard}>
                  <View style={styles.accountRow}>
                    <View style={styles.identityText}>
                      <Text style={styles.fieldLabel}>当前账号</Text>
                      <Text selectable style={styles.body}>{session?.username}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      disabled={signingOut}
                      onPress={logout}
                      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
                      <Text style={styles.headerButtonText}>退出登录</Text>
                    </Pressable>
                  </View>
                  {signOutError ? <Text role="alert" style={styles.error}>{signOutError}</Text> : null}
                </View>
              </>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function LikesLinks() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.likesRow}>
      <Link href={{ pathname: '/likes/[direction]', params: { direction: 'outgoing' } }} asChild>
        <Pressable accessibilityRole="link" style={({ pressed }) => [styles.likesLink, pressed && styles.pressed]}>
          <View style={styles.likesIcon}><Icon name="heart" color={colors.accent} size={19} /></View>
          <Text style={styles.likesLabel}>我的喜欢</Text>
          <Icon name="chevron" color={colors.muted} size={16} />
        </Pressable>
      </Link>
      <Link href={{ pathname: '/likes/[direction]', params: { direction: 'incoming' } }} asChild>
        <Pressable accessibilityRole="link" style={({ pressed }) => [styles.likesLink, pressed && styles.pressed]}>
          <View style={styles.likesIcon}><Icon name="match" color={colors.accent} size={20} /></View>
          <Text style={styles.likesLabel}>喜欢我的人</Text>
          <Icon name="chevron" color={colors.muted} size={16} />
        </Pressable>
      </Link>
    </View>
  );
}

function ScoreCard({ score }: { score: ReturnType<typeof profileCompleteness> }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.scoreCard}>
      <View style={styles.scoreHeader}>
        <Text style={styles.sectionTitle}>完善度</Text>
        <Text style={styles.scorePercent}>{score.percent}%</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.scoreFill, { width: `${score.percent}%` }]} />
      </View>
      {score.modules.map((module) => (
        <ModuleRow key={module.id} module={module} />
      ))}
      <Text style={styles.note}>六个模块都填满是 100%。微信号不计入。</Text>
    </View>
  );
}

function ModuleRow({ module }: { module: CompletenessModule }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.moduleRow}>
      <Text style={styles.moduleTitle}>{module.title}</Text>
      <Text style={styles.moduleDetail}>{module.detail}</Text>
      <Text style={[styles.moduleStatus, module.done && styles.moduleDone]}>{module.done ? '已完善' : '未完善'}</Text>
    </View>
  );
}

function Section({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionCard}>
      <View style={styles.scoreHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
        {detail ? <Text style={styles.moduleDetail}>{detail}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function ProfileSummary({ profile }: { profile: Profile }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const verified = verificationItems.filter((item) => profile.verifications?.[item.id]).map((item) => item.label);
  const prompts = (profile.prompts ?? []).filter((prompt) => prompt.question.trim() && prompt.answer.trim());
  const showMore = Boolean(profile.married || profile.goal || verified.length || prompts.length || profile.wechat);
  return (
    <View style={styles.profileCard}>
      <View style={styles.identity}>
        {profile.photos?.[0] ? (
          <Image source={{ uri: profile.photos[0] }} contentFit="cover" style={styles.avatar} accessibilityLabel="个人照片" />
        ) : (
          <Avatar person={{ ...profile, name: profile.name || '我' }} size={80} />
        )}
        <View style={styles.identityText}>
          <Text style={styles.name}>
            {profile.name || '未设置昵称'}{profile.age > 0 ? <Text style={styles.age}> {profile.age} 岁</Text> : null}
          </Text>
          <View style={styles.location}>
            <Icon name="pin" color={colors.muted} size={16} />
            <Text style={styles.subtitle}>{[profile.city, profile.hometown && `${profile.hometown}人`, profile.occupation].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>关于我</Text>
        <Text style={styles.body}>{profile.bio || '还没有写自我介绍。'}</Text>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>标签</Text>
        {profile.interests.length ? (
          <View style={styles.tags}>
            {profile.interests.map((interest) => (
              <View key={interest} style={styles.tag}>
                <Text style={styles.tagText}>{interest}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.body}>还没有添加标签。</Text>
        )}
      </View>
      {showMore ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>更多资料</Text>
          {profile.married ? <Text style={styles.body}>{profile.married}</Text> : null}
          {profile.goal ? <Text style={styles.body}>脱单目标：{profile.goal}</Text> : null}
          <Text style={styles.body}>{verified.length ? `已认证：${verified.join('、')}` : '还没有认证'}</Text>
          {prompts.map((prompt, index) => (
            <Text key={`${index}-${prompt.question}`} style={styles.body}>{prompt.question}：{prompt.answer}</Text>
          ))}
          {profile.wechat ? <Text style={styles.body}>微信：{profile.wechat}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function Field({ label, narrow, multiline, ...props }: TextInputProps & { label: string; narrow?: boolean }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.field, narrow && styles.narrowField]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        multiline={multiline}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        style={[styles.input, multiline && styles.textArea]}
      />
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  header: {
    minHeight: 74,
    paddingHorizontal: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  title: { color: colors.ink, fontSize: 28, fontWeight: '600', flexShrink: 1 },
  genderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingBottom: 8 },
  genderLabel: { color: colors.muted, fontSize: 13, marginRight: 4 },
  headerButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
  },
  headerButtonText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.72 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { paddingHorizontal: 22, paddingTop: 4, paddingBottom: 28, gap: 14 },
  likesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  likesLink: {
    flex: 1, minWidth: 148, minHeight: 62, borderRadius: 20, borderWidth: 1,
    borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 10,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  likesIcon: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft,
    justifyContent: 'center', alignItems: 'center',
  },
  likesLabel: { color: colors.ink, fontSize: 14, fontWeight: '600', flex: 1 },
  scoreCard: {
    ...colors.cardShadow,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  scoreHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  scorePercent: { color: colors.accent, fontSize: 22, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.subtle, overflow: 'hidden' },
  scoreFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  moduleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  moduleTitle: { flex: 1, color: colors.ink, fontSize: 14 },
  moduleDetail: { color: colors.muted, fontSize: 13 },
  moduleStatus: { width: 52, textAlign: 'right', color: colors.muted, fontSize: 13 },
  moduleDone: { color: colors.accent, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  form: { gap: 14 },
  sectionCard: {
    ...colors.cardShadow,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 12,
  },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoSlot: { width: '30%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.subtle },
  photo: { width: '100%', height: '100%' },
  photoAdd: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoAddText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  photoRemove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  tagRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  tagInput: { flex: 1 },
  addButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: colors.white, fontWeight: '700' },
  choiceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  choiceLabel: { flex: 1, color: colors.ink, fontSize: 15 },
  mark: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markDone: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  markText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  markTextDone: { color: colors.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.ink, fontSize: 14 },
  chipTextSelected: { color: colors.white, fontWeight: '700' },
  prompt: { gap: 10 },
  profileCard: {
    ...colors.cardShadow,
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
    gap: 20,
  },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 80, height: 80, borderRadius: 40 },
  identityText: { flex: 1, gap: 5 },
  name: { color: colors.ink, fontSize: 24, fontWeight: '700' },
  age: { color: colors.muted, fontSize: 16, fontWeight: '500' },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  subtitle: { flexShrink: 1, color: colors.muted, fontSize: 14, lineHeight: 21 },
  section: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 18, gap: 9 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 24 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
  },
  tagText: { color: colors.accent, fontSize: 14, fontWeight: '500' },
  fieldsRow: { flexDirection: 'row', gap: 12 },
  field: { flex: 1, minWidth: 0, gap: 6 },
  narrowField: { flex: 0.5 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: 48,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.background,
    color: colors.ink,
    fontSize: 16,
  },
  textArea: { minHeight: 90, textAlignVertical: 'top' },
  saveButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  saveText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  error: { color: colors.accent, fontSize: 14 },
});
}
