import type { CommentDto } from '@campusdesk/shared';
import { formatDateTime, formatRoleLabel } from '../common/formatters.js';
import { VisibilityBadge } from '../common/StatusBadge.js';

export function CommentThread({ comments }: { comments: CommentDto[] }) {
  return (
    <section className="card stack-md">
      <h2 id="comments-heading" className="card-title">
        Comments ({comments.length})
      </h2>
      {comments.length === 0 ? (
        <p className="text-muted" style={{ margin: 0 }}>
          No comments yet.
        </p>
      ) : (
        <div className="stack-md">
          {comments.map((comment) => (
            <article
              key={comment.id}
              className={`comment-item ${
                comment.visibility === 'internal_staff' ? 'comment-item-internal' : ''
              }`}
            >
              <div className="comment-header">
                <div className="inline-wrap">
                  <strong>{comment.author.displayName}</strong>
                  <span className="badge badge-neutral">
                    {formatRoleLabel(comment.author.role)}
                  </span>
                  <VisibilityBadge visibility={comment.visibility} />
                </div>
                <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                  {formatDateTime(comment.createdAt)}
                </span>
              </div>
              <p className="comment-body">{comment.body}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
