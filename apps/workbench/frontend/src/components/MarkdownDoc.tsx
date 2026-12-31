import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function resolveRelativePath(basePath: string, href: string): string {
  const dirParts = basePath.split("/").slice(0, -1);
  const relParts = href.split("#")[0].split("?")[0].split("/");
  const stack = [...dirParts];
  for (const part of relParts) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

export function MarkdownDoc({
  content,
  basePath,
  onOpenReport,
}: {
  content: string;
  basePath: string;
  onOpenReport: (path: string) => void;
}) {
  return (
    <div className="md-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children }) => (
            <div className="table-scroll">
              <table>{children}</table>
            </div>
          ),
          a: ({ href = "", children }) => {
            const isExternal = /^https?:\/\//i.test(href);
            if (!isExternal && href.endsWith(".md")) {
              const resolved = resolveRelativePath(basePath, href);
              return (
                <a
                  href={`#${encodeURIComponent(resolved)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenReport(resolved);
                  }}
                >
                  {children}
                </a>
              );
            }
            return (
              <a href={href} target={isExternal ? "_blank" : undefined} rel={isExternal ? "noreferrer" : undefined}>
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
