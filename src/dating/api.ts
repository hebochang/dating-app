import { AccountError, postJson } from '@/auth/api';
import type { Session } from '@/auth/storage';

export type PublicProfile = {
  userId: string;
  displayName?: string;
  age?: number;
  city?: string;
  occupation?: string;
  bio?: string;
  interests?: string[];
  avatarObjectKey?: string;
};

export type ChatMessage = {
  messageId: string;
  senderUserId: string;
  sequence: string;
  content: { text?: string; image?: { objectKey: string } };
  acceptedAt: string;
};

export type ConversationSummary = {
  conversationId: string;
  peer?: PublicProfile;
  latestMessage?: ChatMessage;
  latestSequence?: string;
  readSequence?: string;
};

type Match = {
  matchId: string;
  peer?: PublicProfile;
  conversationId?: string;
};

type ProfileResponse = { profile: PublicProfile; version?: string };
export type ProfileInput = Omit<PublicProfile, 'userId'>;
type Cursor = { nextCursor?: string };
export type LikeDirection = 'incoming' | 'outgoing';
export type LikeEntry = {
  peer: PublicProfile;
  matched?: boolean;
  conversationId?: string;
  matchId?: string;
};
const limit = 50;

function request<T>(session: Session, path: string, body: object, key?: string) {
  return postJson<T>(session.origin, path, body, {
    accessToken: session.accessToken,
    key,
    messages: {
      400: '提交的内容格式有误，请检查后重试。',
      401: '登录已过期，请重新登录。',
      403: '你没有权限访问这项内容。',
      404: '这项内容已不可用。',
      409: path === '/v1/profile/update' ? '资料已在其他地方更新，请重新编辑后保存。' : '操作发生冲突，请稍后重试。',
      429: '操作太频繁，请稍后重试。',
    },
  });
}

export async function getProfile(session: Session) {
  try {
    return await request<ProfileResponse>(session, '/v1/profile/get', { userId: session.userId });
  } catch (error) {
    if (error instanceof AccountError && error.status === 404) return null;
    throw error;
  }
}

export async function getPublicProfile(session: Session, userId: string) {
  try {
    const response = await request<ProfileResponse>(session, '/v1/profile/get', { userId });
    return response.profile;
  } catch (error) {
    if (error instanceof AccountError && error.status === 404) return null;
    throw error;
  }
}

export function updateProfile(session: Session, profile: ProfileInput, expectedVersion: string, key: string) {
  return request<ProfileResponse>(session, '/v1/profile/update', { profile, expectedVersion }, key);
}

export function listCandidates(session: Session, cursor = '') {
  return request<Cursor & { candidates?: PublicProfile[] }>(session, '/v1/discovery/candidates', { cursor, limit });
}

export function likeCandidate(session: Session, targetUserId: string, key: string) {
  return request<{ matched?: boolean; conversationId?: string }>(session, '/v1/interaction/like', { targetUserId }, key);
}

export function listLikes(session: Session, direction: LikeDirection, cursor = '') {
  return request<Cursor & { likes?: LikeEntry[] }>(session, '/v1/interaction/likes', { direction, cursor, limit });
}

export async function loadLikes(session: Session, direction: LikeDirection) {
  const likes = new Map<string, LikeEntry>();
  let cursor: string | undefined = '';
  do {
    const page = await listLikes(session, direction, cursor);
    for (const item of page.likes ?? []) likes.set(item.peer.userId, item);
    cursor = page.nextCursor;
  } while (cursor);
  return [...likes.values()];
}

export async function listOutgoingLikedIds(session: Session) {
  return new Set((await loadLikes(session, 'outgoing')).map(({ peer }) => peer.userId));
}

export function listMatches(session: Session, cursor = '') {
  return request<Cursor & { matches?: Match[] }>(session, '/v1/interaction/matches', { cursor, limit });
}

export function listConversations(session: Session, cursor = '') {
  return request<Cursor & { conversations?: ConversationSummary[] }>(session, '/v1/inbox/conversations', { cursor, limit });
}

export async function findConversation(session: Session, conversationId: string) {
  let cursor: string | undefined = '';
  do {
    const page = await listConversations(session, cursor);
    const conversation = page.conversations?.find((item) => item.conversationId === conversationId);
    if (conversation) return conversation;
    cursor = page.nextCursor;
  } while (cursor);
  return null;
}

export async function loadInbox(session: Session) {
  const conversations = new Map<string, ConversationSummary>();
  let cursor: string | undefined = '';
  do {
    const page = await listConversations(session, cursor);
    for (const conversation of page.conversations ?? []) {
      conversations.set(conversation.conversationId, conversation);
    }
    cursor = page.nextCursor;
  } while (cursor);

  cursor = '';
  do {
    const page = await listMatches(session, cursor);
    for (const { conversationId, peer } of page.matches ?? []) {
      if (conversationId && !conversations.has(conversationId)) {
        conversations.set(conversationId, { conversationId, peer });
      }
    }
    cursor = page.nextCursor;
  } while (cursor);
  return [...conversations.values()];
}

export function listMessages(session: Session, conversationId: string, afterSequence: string) {
  return request<{ messages?: ChatMessage[]; hasMore?: boolean }>(
    session, '/v1/inbox/messages', { conversationId, afterSequence, limit },
  );
}

export async function sendText(session: Session, conversationId: string, text: string, clientMessageId: string) {
  const result = await request<{ acceptedMessage: ChatMessage }>(
    session, '/v1/messages/send', { conversationId, clientMessageId, content: { text } }, clientMessageId,
  );
  return result.acceptedMessage;
}

export function markRead(session: Session, conversationId: string, readSequence: string, key: string) {
  return request(session, '/v1/inbox/read', { conversationId, readSequence }, key);
}

export function apiMessage(error: unknown) {
  return error instanceof AccountError ? error.message : '服务暂时不可用，请稍后重试。';
}

export function messageText(message: ChatMessage) {
  return message.content?.text ?? '图片消息';
}

export function compareSequence(left = '0', right = '0') {
  return left.length - right.length || left.localeCompare(right);
}
