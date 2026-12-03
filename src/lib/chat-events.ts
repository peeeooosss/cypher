export const OPEN_CHAT_EVENT = "cyphr:open-chat";

export type ChatComposeTarget = {
  artistId: string;
  artistName: string;
  artistActive: boolean;
  publishedGigs: { id: string; title: string }[];
};

export type ChatOpenDetail = {
  compose?: ChatComposeTarget;
  conversationId?: string;
};
