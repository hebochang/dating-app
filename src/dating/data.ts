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

export type Message = {
  id: string;
  sender: 'me' | 'them';
  text: string;
  time: number;
};

export const initialProfile: Profile = {
  name: '',
  age: 0,
  city: '',
  occupation: '',
  bio: '',
  interests: [],
  photos: [],
  hometown: '',
  goal: '',
  wechat: '',
  verifications: emptyVerifications,
  prompts: emptyPrompts,
  gender: '女',
};
