import {
  emptyPrompts,
  emptyVerifications,
  initialProfile,
  type Gender,
  type Profile,
  type Prompt,
  type VerificationId,
} from './data';

type NormalizedProfile = Profile & {
  photos: string[];
  hometown: string;
  goal: string;
  wechat: string;
  gender: Gender;
  verifications: Record<VerificationId, boolean>;
  prompts: Prompt[];
};

export const photoLimit = 6;
export const tagLimit = 6;
export const promptCount = 3;

export const verificationItems: { id: VerificationId; label: string }[] = [
  { id: 'identity', label: '实名认证' },
  { id: 'education', label: '学历认证' },
  { id: 'avatar', label: '头像认证' },
  { id: 'marriage', label: '婚姻认证' },
];

export type CompletenessModule = {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  ratio: number;
};

export function normalizeProfile(profile?: Partial<Profile> | null): NormalizedProfile {
  const merged = { ...initialProfile, ...profile };
  return {
    ...merged,
    interests: (merged.interests ?? []).map((tag) => tag.trim()).filter(Boolean).slice(0, tagLimit),
    photos: (merged.photos ?? []).filter(Boolean).slice(0, photoLimit),
    verifications: { ...emptyVerifications, ...merged.verifications },
    prompts: emptyPrompts.map((prompt, index) => ({
      question: merged.prompts?.[index]?.question ?? prompt.question,
      answer: merged.prompts?.[index]?.answer ?? prompt.answer,
    })),
    hometown: merged.hometown ?? '',
    goal: merged.goal ?? '',
    wechat: merged.wechat ?? '',
    gender: merged.gender === '男' ? '男' : '女',
  };
}

function counted(filled: number, total: number, id: string, title: string): CompletenessModule {
  const count = Math.max(0, Math.min(filled, total));
  return {
    id,
    title,
    detail: `${count}/${total}`,
    done: count === total,
    ratio: count / total,
  };
}

export function profileCompleteness(profile: Profile): { percent: number; modules: CompletenessModule[] } {
  const current = normalizeProfile(profile);
  const basics = [
    current.age >= 18,
    current.city.trim(),
    current.occupation.trim(),
    current.hometown.trim(),
    current.married,
    current.goal.trim(),
  ].filter(Boolean).length;
  const answered = current.prompts.filter((prompt) => prompt.question.trim() && prompt.answer.trim()).length;
  const verified = verificationItems.filter((item) => current.verifications[item.id]).length;
  const bioFilled = current.bio.trim().length > 0;
  const modules = [
    counted(current.photos.length, photoLimit, 'photos', '照片'),
    counted(current.interests.length, tagLimit, 'tags', '标签'),
    counted(verified, verificationItems.length, 'verifications', '四重认证'),
    counted(basics, 6, 'basics', '基础资料'),
    {
      id: 'bio',
      title: '自我介绍',
      detail: bioFilled ? '已填写' : '未填写',
      done: bioFilled,
      ratio: bioFilled ? 1 : 0,
    },
    counted(answered, promptCount, 'prompts', '个性问答'),
  ];
  const percent = Math.round((modules.reduce((sum, module) => sum + module.ratio, 0) / modules.length) * 100);
  return { percent, modules };
}

function checkCompleteness() {
  const empty = profileCompleteness(initialProfile);
  const partial = {
    ...initialProfile,
    age: 28,
    city: '上海',
    occupation: '产品经理',
    bio: '喜欢旅行',
    interests: ['散步', '阅读', '音乐'],
  };
  const sample = profileCompleteness(partial);
  const full = profileCompleteness({
    ...partial,
    hometown: '杭州',
    married: '未婚',
    goal: '认真恋爱',
    photos: Array.from({ length: photoLimit }, () => 'photo'),
    interests: Array.from({ length: tagLimit }, (_, index) => `标签${index}`),
    verifications: { identity: true, education: true, avatar: true, marriage: true },
    prompts: emptyPrompts.map(() => ({ question: '问题', answer: '回答' })),
  });
  if (empty.percent !== 0 || sample.percent !== 33 || full.percent !== 100) {
    throw new Error(`completeness check failed: ${empty.percent}, ${sample.percent}, ${full.percent}`);
  }
}

checkCompleteness();
