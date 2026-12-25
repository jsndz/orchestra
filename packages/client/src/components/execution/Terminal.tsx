import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";

export interface TerminalHandle {
  clear: () => void;
  focus: () => void;
  exportText: () => string;
  findNext: (query: string) => void;
  findPrevious: (query: string) => void;
  clearSearch: () => void;
}

type Props = {
  terminalId: string;
  isActive: boolean;
};

const Terminal = forwardRef<TerminalHandle, Props>(function Terminal(
  { terminalId, isActive },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const isActiveRef = useRef(isActive);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useImperativeHandle(ref, () => ({
    clear: () => {
      termRef.current?.clear();
    },
    focus: () => {
      termRef.current?.focus();
    },
    exportText: () => {
      const term = termRef.current;
      if (!term) return "";
      const buffer = term.buffer.active;
      const lines: string[] = [];
      for (let i = 0; i < buffer.length; i++) {
        const line = buffer.getLine(i);
        if (line) lines.push(line.translateToString(true));
      }
      return lines.join("\n");
    },
    findNext: (query: string) => {
      if (query) searchRef.current?.findNext(query, { incremental: true });
    },
    findPrevious: (query: string) => {
      if (query) searchRef.current?.findPrevious(query);
    },
    clearSearch: () => {
      searchRef.current?.clearDecorations();
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new XTerm({
      cursorBlink: true,
      cursorStyle: "bar",
      fontFamily: "JetBrains Mono, Fira Code, ui-monospace, monospace",
      fontSize: 12.5,
      lineHeight: 1.35,
      scrollback: 10000,
      convertEol: true,
      theme: {
        background: "#09090b",
        foreground: "#e4e4e7",
        cursor: "#e1f4f3",
        cursorAccent: "#09090b",
        selectionBackground: "rgba(225, 244, 243, 0.25)",
        black: "#18181b",
        red: "#f87171",
        green: "#34d399",
        yellow: "#fbbf24",
        blue: "#60a5fa",
        magenta: "#c084fc",
        cyan: "#22d3ee",
        white: "#f4f4f5",
        brightBlack: "#52525b",
        brightRed: "#fca5a5",
        brightGreen: "#6ee7b7",
        brightYellow: "#fde047",
        brightBlue: "#93c5fd",
        brightMagenta: "#d8b4fe",
        brightCyan: "#67e8f9",
        brightWhite: "#ffffff",
      },
    });

    const fitAddon = new FitAddon();
    const searchAddon = new SearchAddon();
    const webLinksAddon = new WebLinksAddon((_event, uri) => {
      if (window.api?.openExternal) {
        window.api.openExternal(uri);
      } else {
        window.open(uri, "_blank");
      }
    });

    term.loadAddon(fitAddon);
    term.loadAddon(searchAddon);
    term.loadAddon(webLinksAddon);
    term.open(container);

    termRef.current = term;
    fitRef.current = fitAddon;
    searchRef.current = searchAddon;

    let rafId: number | null = null;
    const scheduleFit = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (!container || container.clientWidth < 16 || container.clientHeight < 16) return;
        try {
          fitAddon.fit();
          if (window.api?.resizeTerminal && term.cols > 0 && term.rows > 0) {
            window.api.resizeTerminal(terminalId, term.cols, term.rows);
          }
        } catch {
          // ignore fit errors during layout transitions
        }
      });
    };

    scheduleFit();

    term.attachCustomKeyEventHandler((event) => {
      const isCopy =
        ((event.ctrlKey || event.metaKey) && event.code === "KeyC") ||
        (event.ctrlKey && event.shiftKey && event.code === "KeyC");
      if (isCopy && term.hasSelection()) {
        navigator.clipboard.writeText(term.getSelection());
        return false;
      }
      return true;
    });

    const handleContextMenu = (e: MouseEvent) => {
      if (term.hasSelection()) {
        e.preventDefault();
        navigator.clipboard.writeText(term.getSelection());
      }
    };
    container.addEventListener("contextmenu", handleContextMenu);

    const resizeObserver = new ResizeObserver(scheduleFit);
    resizeObserver.observe(container);

    const onInput = term.onData((data) => {
      window.api?.sendTerminalInput?.(terminalId, data);
    });

    const unsubscribe = window.api?.onExecutionEvent?.((msg) => {
      if (msg?.terminalId === terminalId && typeof msg.data === "string") {
        term.write(msg.data);
      }
    });

    if (window.api?.terminalReady) {
      window.api.terminalReady(terminalId);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener("contextmenu", handleContextMenu);
      onInput.dispose();
      unsubscribe?.();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      searchRef.current = null;
    };
  }, [terminalId]);

  useEffect(() => {
    if (!isActive) return;
    const raf = requestAnimationFrame(() => {
      const container = containerRef.current;
      const term = termRef.current;
      if (!container || !term || container.clientWidth < 16 || container.clientHeight < 16) return;
      try {
        fitRef.current?.fit();
        if (window.api?.resizeTerminal && term.cols > 0 && term.rows > 0) {
          window.api.resizeTerminal(terminalId, term.cols, term.rows);
        }
        term.focus();
      } catch {
        // ignore fit errors when hidden
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isActive, terminalId]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full min-h-0 bg-[#09090b] overflow-hidden px-3 py-2"
    />
  );
});

export default Terminal;
