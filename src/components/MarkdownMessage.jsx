import { memo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';
import './MarkdownMessage.css';

function extractTextContent(node) {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join('');
  }
  if (node && typeof node === 'object' && node.props?.children !== undefined) {
    return extractTextContent(node.props.children);
  }
  return '';
}

function getCodeLanguage(codeElement) {
  const className = codeElement?.props?.className || '';
  const match = className.match(/language-([a-zA-Z0-9_+-]+)/);
  return match ? match[1] : 'code';
}

function CodeBlock({ children }) {
  const [copied, setCopied] = useState(false);
  const codeElement = Array.isArray(children) ? children[0] : children;
  const language = getCodeLanguage(codeElement);
  const rawCode = extractTextContent(
    codeElement?.props?.children ?? children
  ).replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable; ignore silently
    }
  };

  return (
    <div className="md-codeblock">
      <div className="md-codeblock__header">
        <span className="md-codeblock__lang">{language}</span>
        <button
          type="button"
          className={`md-codeblock__copy ${copied ? 'is-copied' : ''}`}
          onClick={handleCopy}
          aria-label={copied ? 'Code copied' : 'Copy code'}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="md-codeblock__pre">{children}</pre>
    </div>
  );
}

const MARKDOWN_COMPONENTS = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  table: ({ children }) => (
    <div className="md-table-wrap">
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children, ...props }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
      {children}
    </a>
  ),
};

function MarkdownMessage({ content, isStreaming = false }) {
  return (
    <div className={`md-content ${isStreaming ? 'is-streaming' : ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={MARKDOWN_COMPONENTS}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && (
        <span className="md-streaming-cursor" aria-hidden="true" />
      )}
    </div>
  );
}

export default memo(MarkdownMessage);
