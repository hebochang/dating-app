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
import { type MarriedStatus, type Profile, type Prompt, type VerificationId } from '@/dating/data';
import { Avatar, Icon, SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useAccountGender } from '@/auth/gender';
import { useDating } from '@/dating/state';
import { AccountError } from '@/auth/api';
import { useAuth } from '@/auth/session';
import { apiMessage, getProfile, listConversations, listLikes, updateProfile, type ProfileInput } from '@/dating/api';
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
  });
}

export default function ProfileScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { profile, ready, saveProfile } = useDating();
  const { session, signOut } = useAuth();
  const { gender } = useAccountGender();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showScore, setShowScore] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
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
  const summary = normalizeProfile(displayedProfile);
  const score = profileCompleteness(draft ? profileFromDraft(draft) : summary);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <SocialPageBackground />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        {draft && (
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>编辑资料</Text>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={finishEditing}
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
              <Text style={styles.headerButtonText}>取消</Text>
            </Pressable>
          </View>
        )}

        {!ready ? (
          <View style={styles.loading}>
            <ActivityIndicator accessibilityLabel="正在读取资料" color={colors.accent} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={[styles.content, !draft && styles.overview]} keyboardShouldPersistTaps="handled">
            {draft ? (
              <View style={styles.form}>
                <ScoreCard score={score} />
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
                <ProfileIdentity profile={summary} percent={score.percent} onEdit={startEditing} />
                <ProfileMetrics />
                {publicProfile.data === null ? (
                  <Text style={styles.visibilityNote}>保存公开资料后，其他用户可以找到你。</Text>
                ) : null}
                <View style={styles.group}>
                  <ProfileRow icon="profile" label="个人资料" expanded={showProfile} onPress={() => setShowProfile(!showProfile)} />
                  {showProfile && <ProfileSummary profile={summary} />}
                  <View style={styles.divider} />
                  <ProfileRow icon="edit" label="资料完善度" detail={`${score.percent}%`} expanded={showScore} onPress={() => setShowScore(!showScore)} />
                  {showScore && <View style={styles.expandedScore}><ScoreCard score={score} embedded /></View>}
                </View>
                <View style={styles.group}>
                  <View style={styles.settingsRow}>
                    <View style={styles.rowIcon}><Icon name="profile" size={20} /></View>
                    <Text style={styles.rowLabel}>当前账号</Text>
                    <Text numberOfLines={1} selectable style={styles.accountName}>{session?.username}</Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.settingsRow}>
                    <View style={styles.rowIcon}><Icon name="profile" size={20} /></View>
                    <Text style={styles.rowLabel}>性别</Text>
                    <Text style={styles.accountName}>{gender}</Text>
                  </View>
                  <View style={styles.divider} />
                  <ProfileRow icon="back" label={signingOut ? '正在退出…' : '退出登录'} onPress={logout} disabled={signingOut} />
                  {signOutError ? <Text role="alert" style={[styles.error, styles.visibilityNote]}>{signOutError}</Text> : null}
                </View>
              </>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ProfileIdentity({ profile, percent, onEdit }: { profile: Profile; percent: number; onEdit: () => void }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const details = [profile.age > 0 ? `${profile.age} 岁` : '', profile.city, profile.hometown && `${profile.hometown}人`, profile.occupation].filter(Boolean).join(' · ');
  return (
    <View style={styles.identity}>
      <View style={styles.avatarWrap}>
        <View style={styles.avatarRing}>
          {profile.photos?.[0] ? (
            <Image source={{ uri: profile.photos[0] }} contentFit="cover" style={styles.avatar} accessibilityLabel="个人照片" />
          ) : (
            <Avatar person={{ name: profile.name || '我' }} size={68} />
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`编辑资料，完善度 ${percent}%`}
          onPress={onEdit}
          style={({ pressed }) => [styles.percentBadge, pressed && styles.pressed]}>
          <Icon name="edit" color={colors.accent} size={12} />
          <Text style={styles.percentText}>{percent}%</Text>
        </Pressable>
      </View>
      <View style={styles.identityText}>
        <Text accessibilityRole="header" style={styles.name} numberOfLines={2}>{profile.name || '未设置昵称'}</Text>
        {details ? <Text style={styles.subtitle} numberOfLines={2}>{details}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onEdit}
        style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
        <Text style={styles.editLabel}>编辑资料</Text>
        <Icon name="chevron" color={colors.muted} size={15} />
      </Pressable>
    </View>
  );
}

function ProfileMetrics() {
  const styles = useThemedStyles(createStyles);
  const { session } = useAuth();
  const getCounts = useCallback(async () => {
    if (!session) return null;
    const [outgoing, incoming, inbox] = await Promise.all([
      listLikes(session, 'outgoing'),
      listLikes(session, 'incoming'),
      listConversations(session),
    ]);
    return [
      `${outgoing.likes?.length ?? 0}${outgoing.nextCursor ? '+' : ''}`,
      `${incoming.likes?.length ?? 0}${incoming.nextCursor ? '+' : ''}`,
      `${inbox.conversations?.length ?? 0}${inbox.nextCursor ? '+' : ''}`,
    ];
  }, [session]);
  const { data, error, refresh } = useFocusedLoad(getCounts);
  const metrics = [
    { label: '我心动的', href: { pathname: '/likes/[direction]', params: { direction: 'outgoing' } } },
    { label: '心动我的', href: { pathname: '/likes/[direction]', params: { direction: 'incoming' } } },
    { label: '会话', href: '/messages' },
  ] as const;

  return (
    <View>
      <View style={styles.metrics}>
        {metrics.map(({ label, href }, index) => (
          <Link key={label} href={href} asChild>
            <Pressable accessibilityRole="link" style={styles.metric}>
              <Text style={styles.metricValue}>{data?.[index] ?? '—'}</Text>
              <Text style={styles.metricLabel}>{label}</Text>
            </Pressable>
          </Link>
        ))}
      </View>
      {error && !data ? (
        <Pressable accessibilityRole="button" onPress={refresh} style={styles.metricRetry}>
          <Text style={styles.error}>数量加载失败，点击重试</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ProfileRow({ icon, label, detail, expanded, onPress, disabled }: {
  icon: 'profile' | 'edit' | 'back';
  label: string;
  detail?: string;
  expanded?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.settingsRow, pressed && styles.pressed]}>
      <View style={styles.rowIcon}><Icon name={icon} size={20} /></View>
      <Text style={styles.rowLabel}>{label}</Text>
      {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      {expanded !== undefined && (
        <View style={expanded && styles.openChevron}><Icon name="chevron" color={colors.muted} size={17} /></View>
      )}
    </Pressable>
  );
}

function ScoreCard({ score, embedded = false }: { score: ReturnType<typeof profileCompleteness>; embedded?: boolean }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={embedded ? styles.scoreInsideGroup : styles.scoreCard}>
      {!embedded && <View style={styles.scoreHeader}>
        <Text style={styles.sectionTitle}>完善度</Text>
        <Text style={styles.scorePercent}>{score.percent}%</Text>
      </View>}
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
  const styles = useThemedStyles(createStyles);
  const verified = verificationItems.filter((item) => profile.verifications?.[item.id]).map((item) => item.label);
  const prompts = (profile.prompts ?? []).filter((prompt) => prompt.question.trim() && prompt.answer.trim());
  const showMore = Boolean(profile.married || profile.goal || verified.length || prompts.length || profile.wechat);
  return (
    <View style={styles.profileCard}>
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
    minHeight: ui.headerHeight,
    paddingHorizontal: ui.gutter,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  title: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '700', flexShrink: 1 },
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
  content: { paddingHorizontal: ui.gutter, paddingTop: 4, paddingBottom: 28, gap: 14 },
  overview: { paddingTop: 28, gap: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 9, paddingBottom: 5 },
  avatarWrap: { alignItems: 'center', width: 78, alignSelf: 'flex-start' },
  avatarRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: colors.frame },
  avatar: { width: 68, height: 68, borderRadius: 34 },
  percentBadge: {
    marginTop: -12, borderRadius: 13, backgroundColor: colors.surface, paddingHorizontal: 7,
    minHeight: 25, flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.line,
  },
  percentText: { color: colors.accent, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  identityText: { flex: 1, minWidth: 0, gap: 5, paddingBottom: 6 },
  name: { color: colors.ink, fontSize: 21, lineHeight: 27, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  editButton: {
    flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, paddingLeft: 2,
  },
  editLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  metrics: { flexDirection: 'row', alignItems: 'stretch', marginHorizontal: 2, marginVertical: 3 },
  metric: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 69, gap: 4 },
  metricValue: { color: colors.ink, fontSize: 26, lineHeight: 31, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricLabel: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  metricRetry: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  visibilityNote: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingHorizontal: 16, paddingBottom: 3 },
  group: {
    backgroundColor: colors.surface, borderRadius: ui.cardRadius, borderWidth: 1,
    borderColor: colors.line, overflow: 'hidden',
  },
  settingsRow: {
    minHeight: 59, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 7, paddingHorizontal: 16,
  },
  rowIcon: { width: 24, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, color: colors.ink, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  rowDetail: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  accountName: { color: colors.muted, fontSize: 13, flexShrink: 1, maxWidth: '46%' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 51, marginRight: 16, backgroundColor: colors.line },
  openChevron: { transform: [{ rotate: '90deg' }] },
  expandedScore: { paddingHorizontal: 16, paddingBottom: 16 },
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
  scoreInsideGroup: { gap: 8 },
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
  tagInput: { flex: 1, minWidth: 0 },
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
  profileCard: { paddingHorizontal: 16, paddingBottom: 16, gap: 15 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingTop: 12, gap: 7 },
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
