import { inject, Injectable } from '@angular/core';

import type { Blog, BlogComment, BlogCommentInput, BlogInput } from '@shared/blog-api';

import { ApiClient } from '../../../core/services/api-client';

/** The /api/blogs endpoints. Each one throws an ApiError with a message fit to show. */
@Injectable({ providedIn: 'root' })
export class BlogsApi {
  private readonly api = inject(ApiClient);

  async list(): Promise<Blog[]> {
    return (await this.api.getJson<{ blogs: Blog[] }>('/api/blogs')).blogs;
  }

  get(id: number): Promise<Blog> {
    return this.api.getJson<Blog>(`/api/blogs/${id}`);
  }

  create(input: BlogInput): Promise<Blog> {
    return this.api.sendJson<Blog>('POST', '/api/blogs', input);
  }

  update(id: number, input: BlogInput): Promise<Blog> {
    return this.api.sendJson<Blog>('PUT', `/api/blogs/${id}`, input);
  }

  like(id: number, on: boolean): Promise<number[]> {
    return this.setLike(`/api/blogs/${id}/like`, on);
  }

  addComment(id: number, input: BlogCommentInput): Promise<BlogComment> {
    return this.api.sendJson<BlogComment>('POST', `/api/blogs/${id}/comments`, input);
  }

  editComment(id: number, commentId: number, text: string): Promise<BlogComment> {
    return this.api.sendJson<BlogComment>('PUT', `/api/blogs/${id}/comments/${commentId}`, { text });
  }

  removeComment(id: number, commentId: number): Promise<unknown> {
    return this.api.sendJson('DELETE', `/api/blogs/${id}/comments/${commentId}`);
  }

  likeComment(id: number, commentId: number, on: boolean): Promise<number[]> {
    return this.setLike(`/api/blogs/${id}/comments/${commentId}/like`, on);
  }

  /** Adds or removes the signed-in user's upvote and returns everyone's. */
  private async setLike(path: string, on: boolean): Promise<number[]> {
    return (await this.api.sendJson<{ likes: number[] }>(on ? 'PUT' : 'DELETE', path)).likes;
  }

  remove(id: number): Promise<unknown> {
    return this.api.sendJson('DELETE', `/api/blogs/${id}`);
  }
}
