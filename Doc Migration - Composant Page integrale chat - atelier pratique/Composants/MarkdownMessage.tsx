import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  MoreHorizontal,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import CiaAccordionRenderer from './CiaAccordionRenderer';
import CiaMethodoAccordionRenderer from './CiaMethodoAccordionRenderer';
import CiaQcmAccordionRenderer from './CiaQcmAccordionRenderer';

interface MarkdownMessageProps {
  content: string;
  isDark?: boolean;
}

const InteractiveTable: React.FC<React.TableHTMLAttributes<HTMLTableElement>> = ({
  children,
  className,
  ...rest
}) => {
  const tableRef = useRef<HTMLTableElement | null>(null);
  const [copied, setCopied] = useState(false);

  const extractMatrix = (): string[][] => {
    const tbl = tableRef.current;
    if (!tbl) return [];
    const rows = Array.from(tbl.querySelectorAll('tr'));
    return rows.map((tr) =>
      Array.from(tr.querySelectorAll('th, td')).map((cell) =>
        (cell.textContent || '').replace(/\s+/g, ' ').trim(),
      ),
    );
  };

  const handleCopyTable = async () => {
    const matrix = extractMatrix();
    if (matrix.length === 0) return;
    const tsv = matrix.map((row) => row.join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportCsv = () => {
    const matrix = extractMatrix();
    if (matrix.length === 0) return;
    const csv = matrix
      .map((row) =>
        row.map((val) => `"${val.replace(/"/g, '""')}"`).join(';'),
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `e-audit-table-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const tbl = tableRef.current;
    if (!tbl) return;
    const wb = XLSX.utils.table_to_book(tbl, { sheet: 'E-Audit' });
    XLSX.writeFile(wb, `e-audit-table-${Date.now()}.xlsx`);
  };

  const handleOpenContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!tableRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const anchorTarget =
      tableRef.current.querySelector('tbody td, td, th') || tableRef.current;
    anchorTarget.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: Math.max(12, rect.right - 300),
        clientY: rect.bottom + 6,
      }),
    );
  };

  return (
    <div className="eaudit-table-card my-3 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-800/60">
        <div className="flex items-center gap-2">
          <span className="font-medium text-zinc-600 dark:text-zinc-300">
            Menu Table
          </span>
          <span className="hidden sm:inline text-[10px] text-zinc-400 dark:text-zinc-500">
            · Clic droit : Menu contextuel complet (menu.js)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleOpenContextMenu}
            title="Ouvrir le menu contextuel Menu Table (menu.js)"
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <MoreHorizontal className="h-3 w-3" />
            <span>Menu Table</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyTable()}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-600" />
                <span>Copié</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copier</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="h-3 w-3" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1 rounded-md bg-[#7B1E3A]/10 px-2 py-0.5 font-medium text-[#7B1E3A] transition-colors hover:bg-[#7B1E3A]/20 dark:bg-[#ff8fa8]/15 dark:text-[#ff8fa8] dark:hover:bg-[#ff8fa8]/25 cursor-pointer"
          >
            <FileSpreadsheet className="h-3 w-3" />
            <span>Excel</span>
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table ref={tableRef} className={className} {...rest}>
          {children}
        </table>
      </div>
    </div>
  );
};

const MarkdownMessageInner: React.FC<MarkdownMessageProps> = ({
  content,
  isDark = false,
}) => {
  if (content.startsWith('__CIA_QCM_ACCORDION__')) {
    try {
      const data = JSON.parse(content.slice('__CIA_QCM_ACCORDION__'.length));
      return <CiaQcmAccordionRenderer data={data} isDark={isDark} />;
    } catch {
      // Fallback to markdown
    }
  }

  if (content.startsWith('__CIA_METHODO_ACCORDION__')) {
    try {
      const data = JSON.parse(content.slice('__CIA_METHODO_ACCORDION__'.length));
      return <CiaMethodoAccordionRenderer data={data} isDark={isDark} />;
    } catch {
      // Fallback
    }
  }

  if (content.startsWith('__CIA_ACCORDION__')) {
    try {
      const data = JSON.parse(content.slice('__CIA_ACCORDION__'.length));
      return <CiaAccordionRenderer data={data} isDark={isDark} />;
    } catch {
      // Fallback
    }
  }

  if (content.startsWith('__METHODO_REVISION_ACCORDION__')) {
    try {
      const data = JSON.parse(
        content.slice('__METHODO_REVISION_ACCORDION__'.length),
      );
      return <CiaMethodoAccordionRenderer data={data} isDark={isDark} />;
    } catch {
      // Fallback
    }
  }

  if (content.startsWith('__GUIDE_COMMANDES_ACCORDION__')) {
    try {
      const raw = JSON.parse(
        content.slice('__GUIDE_COMMANDES_ACCORDION__'.length),
      );
      const sections = Array.isArray(raw) && raw[0]?.data ? raw[0].data : raw;
      return <CiaAccordionRenderer data={sections} isDark={isDark} />;
    } catch {
      // Fallback
    }
  }

  return (
    <div className="prose max-w-none break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeRaw]}
        components={{
          table: (props) => <InteractiveTable {...props} />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

export const MarkdownMessage = React.memo(
  MarkdownMessageInner,
  (prev, next) => prev.content === next.content && prev.isDark === next.isDark,
);
