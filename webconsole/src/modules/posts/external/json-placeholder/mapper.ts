import type { Post } from '../../types';
import type { JsonPlaceholderPost } from './types';

export function toPost(src: JsonPlaceholderPost): Post {
  return {
    id: src.id,
    authorId: src.userId,
    title: src.title,
    body: src.body,
  };
}
