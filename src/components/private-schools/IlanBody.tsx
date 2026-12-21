import { cn } from "@/lib/cn";
import { parseMarkdown, type Block, type Inline } from "@/lib/blog-markdown";
import { ILAN_LINK } from "./styles";

// Okulun gönderdiği tanıtım metni (.ilan dünyası). Markdown ağaca çevrilip
// eleman eleman basılır; hiçbir metin HTML olarak yorumlanmaz. Dış bağlantılar
// ücretli içerik olduğu için rel="sponsored nofollow" taşır.

function isExternal(href: string) {
  return /^https?:\/\//i.test(href);
}

function InlineNodes({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return node.value;
      case "strong":
        return (
          <strong key={index} className="font-semibold text-[var(--ilan-ink)]">
            <InlineNodes nodes={node.children} />
          </strong>
        );
      case "em":
        return (
          <em key={index}>
            <InlineNodes nodes={node.children} />
          </em>
        );
      case "mark":
        return (
          <mark key={index} className="rounded-[3px] bg-[var(--ilan-brass-tint)] px-0.5 text-[var(--ilan-ink)]">
            <InlineNodes nodes={node.children} />
          </mark>
        );
      case "code":
        return (
          <code key={index} className="rounded bg-[var(--ilan-brass-tint)] px-1 font-mono text-[0.9em]">
            {node.value}
          </code>
        );
      case "link":
        return isExternal(node.href) ? (
          <a key={index} href={node.href} target="_blank" rel="sponsored nofollow noopener noreferrer" className={ILAN_LINK}>
            <InlineNodes nodes={node.children} />
          </a>
        ) : (
          <a key={index} href={node.href} className={ILAN_LINK}>
            <InlineNodes nodes={node.children} />
          </a>
        );
    }
  });
}

function Paragraphs({ paragraphs }: { paragraphs: Inline[][] }) {
  return paragraphs.map((paragraph, index) => (
    <p key={index} className={index ? "mt-2" : ""}>
      <InlineNodes nodes={paragraph} />
    </p>
  ));
}

function BlockNode({ block, first }: { block: Block; first: boolean }) {
  const spacing = first ? "" : "mt-4";
  switch (block.type) {
    case "heading":
      // Sayfadaki bölüm başlıkları h2; okulun metnindeki başlıklar alt düzeyde kalır.
      return (
        <h3 className={cn("font-display text-lg leading-snug font-bold tracking-tight text-[var(--ilan-ink)]", first ? "" : "mt-6")}>
          <InlineNodes nodes={block.children} />
        </h3>
      );
    case "paragraph":
      return (
        <p className={spacing}>
          <InlineNodes nodes={block.children} />
        </p>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className={cn(spacing, "space-y-1.5")}>
          {block.items.map((item, index) => (
            <li key={index} className="relative pl-6">
              {block.ordered ? (
                <span aria-hidden="true" className="absolute top-[0.2em] left-0 font-mono text-[12px] font-semibold text-[var(--ilan-brass)]">
                  {index + 1}.
                </span>
              ) : (
                <span aria-hidden="true" className="absolute top-[0.7em] left-1 h-1.5 w-1.5 rounded-full bg-[var(--ilan-brass)]" />
              )}
              <InlineNodes nodes={item} />
            </li>
          ))}
        </Tag>
      );
    }
    case "quote":
    case "callout":
      return (
        <blockquote className={cn(spacing, "border-l-2 border-[var(--ilan-brass)] pl-4 text-[var(--ilan-ink)]")}>
          <Paragraphs paragraphs={block.paragraphs} />
        </blockquote>
      );
    case "image":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={block.src} alt={block.alt} loading="lazy" decoding="async" className={cn(spacing, "h-auto w-full rounded-xl border border-[var(--ilan-line)]")} />
      );
    case "table":
      return (
        <div role="region" aria-label="Tablo" tabIndex={0} className={cn(spacing, "overflow-x-auto")}>
          <table className="w-full border-collapse text-left text-[0.95rem]">
            <thead>
              <tr>
                {block.head.map((cell, index) => (
                  <th key={index} className="border-b border-[var(--ilan-ink)]/30 py-2 pr-4 font-semibold text-[var(--ilan-ink)]">
                    <InlineNodes nodes={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => (
                    <td key={index} className="border-b border-[var(--ilan-line)] py-2 pr-4">
                      <InlineNodes nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "rule":
      return <hr className={cn(spacing, "border-[var(--ilan-line)]")} />;
  }
}

export function IlanBody({ source, className }: { source: string; className?: string }) {
  const blocks = parseMarkdown(source);
  if (blocks.length === 0) return null;
  return (
    <div className={cn("max-w-[68ch] font-reading text-[1.0625rem] leading-[1.7] text-[var(--ilan-ink-soft)]", className)}>
      {blocks.map((block, index) => (
        <BlockNode key={index} block={block} first={index === 0} />
      ))}
    </div>
  );
}
