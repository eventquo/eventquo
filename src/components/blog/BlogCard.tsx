import { Link } from "react-router-dom";
import { Calendar, Clock } from "lucide-react";

export interface BlogCardData {
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image_url: string | null;
  category: string | null;
  author_name: string | null;
  published_at: string | null;
  read_minutes: number;
}

const formatDate = (iso: string | null) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const BlogCard = ({ post }: { post: BlogCardData }) => {
  return (
    <Link
      to={`/blog/${post.slug}`}
      className="group flex flex-col bg-card border border-border rounded-xl overflow-hidden hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
    >
      <div className="aspect-[16/10] overflow-hidden bg-muted">
        {post.cover_image_url ? (
          <img
            src={post.cover_image_url}
            alt={post.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-accent/20 to-primary/10 flex items-center justify-center">
            <span className="text-accent/40 font-display text-5xl">EQ</span>
          </div>
        )}
      </div>
      <div className="flex-1 flex flex-col p-6">
        {post.category && (
          <span className="text-xs font-sans font-semibold tracking-widest uppercase text-accent mb-3">
            {post.category}
          </span>
        )}
        <h3 className="text-xl font-display font-semibold text-foreground mb-2 leading-tight group-hover:text-accent transition-colors line-clamp-2">
          {post.title}
        </h3>
        {post.excerpt && (
          <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3 mb-4 flex-1">
            {post.excerpt}
          </p>
        )}
        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-4 border-t border-border">
          {post.author_name && <span className="font-medium">{post.author_name}</span>}
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3 h-3" />
            <span>{formatDate(post.published_at)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3 h-3" />
            <span>{post.read_minutes} min</span>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default BlogCard;
