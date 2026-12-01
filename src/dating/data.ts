export type Gender = '男' | '女';

export type MarriedStatus = '未婚' | '已婚';

export type VerificationId = 'identity' | 'education' | 'avatar' | 'marriage';

export type Prompt = {
  question: string;
  answer: string;
};

export const emptyVerifications: Record<VerificationId, boolean> = {
  identity: false,
  education: false,
  avatar: false,
  marriage: false,
};

export const emptyPrompts: Prompt[] = [
  { question: '', answer: '' },
  { question: '', answer: '' },
  { question: '', answer: '' },
];

export type Profile = {
  name: string;
  age: number;
  city: string;
  occupation: string;
  bio: string;
  interests: string[];
  photo?: number;
  photos?: string[];
  hometown?: string;
  married?: MarriedStatus;
  goal?: string;
  verifications?: Record<VerificationId, boolean>;
  prompts?: Prompt[];
  wechat?: string;
  gender?: Gender;
};

export type Person = Profile & { id: string; photo: number };

export type Message = {
  id: string;
  sender: 'me' | 'them';
  text: string;
  time: number;
};

export const people: Person[] = [
  {
    id: 'lin',
    name: '林知夏',
    age: 27,
    city: '上海',
    occupation: '插画师',
    bio: '喜欢逛展、拍街景，也喜欢周末睡到自然醒。最近在找一家值得常去的咖啡店。',
    interests: ['摄影', '看展', '咖啡'],
    photo: require('@/assets/people/lin.jpg'),
  },
  {
    id: 'zhou',
    name: '周雨桐',
    age: 26,
    city: '杭州',
    occupation: '建筑设计师',
    bio: '周末常往山里走。下雨就留在家做饭，或者看一部很久以前收藏的电影。',
    interests: ['徒步', '做饭', '电影'],
    photo: require('@/assets/people/zhou.jpg'),
  },
  {
    id: 'xu',
    name: '许安然',
    age: 29,
    city: '上海',
    occupation: '编辑',
    bio: '爱逛旧书店，做了一份一直吃不完的面包地图。想认识也愿意慢慢逛的人。',
    interests: ['阅读', '烘焙', '旅行'],
    photo: require('@/assets/people/xu.jpg'),
  },
  {
    id: 'chen',
    name: '陈序',
    age: 28,
    city: '上海',
    occupation: '产品设计师',
    bio: '平时做设计，周末打球。喜欢记下路上遇见的好店。',
    interests: ['篮球', '设计', '咖啡'],
    photo: require('@/assets/people/chen.jpg'),
  },
  {
    id: 'gu',
    name: '顾言',
    age: 30,
    city: '苏州',
    occupation: '工程师',
    bio: '会弹一点吉他，喜欢骑车去没去过的街道。',
    interests: ['骑行', '音乐', '旅行'],
    photo: require('@/assets/people/gu.jpg'),
  },
];

export const initialMatchIds = ['chen', 'gu'];
export const mutualLikeIds = ['lin', 'xu'];

export const initialProfile: Profile = {
  name: '林一',
  age: 28,
  city: '上海',
  occupation: '产品经理',
  bio: '喜欢步行去认识一座城市，周末常在书店和咖啡店之间。',
  interests: ['散步', '阅读', '音乐'],
  photos: [],
  hometown: '',
  goal: '',
  wechat: '',
  verifications: emptyVerifications,
  prompts: emptyPrompts,
  gender: '女',
};

export const initialMessages: Record<string, Message[]> = {
  chen: [
    { id: 'chen-hello', sender: 'them', text: '你好，很高兴认识你！', time: Date.parse('2026-11-24T19:20:00+08:00') },
    { id: 'chen-cafe', sender: 'them', text: '看到你也喜欢咖啡，有常去的店吗？', time: Date.parse('2026-11-24T19:21:00+08:00') },
  ],
};
