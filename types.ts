
export interface ChatMessage {
  id: string;
  role: 'user' | 'bot' | 'system';
  content: string;
  audio?: string;
}