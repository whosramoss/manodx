export type TableAlign = 'left' | 'center' | 'right' | null;

export interface SourcePosition {
  startLine: number;
  endLine: number;
}

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'emphasis'; children: InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'link'; url: string; children: InlineNode[] }
  | { type: 'image'; url: string; alt: string };

export type BlockNode =
  | { type: 'heading'; depth: number; children: InlineNode[]; position?: SourcePosition }
  | { type: 'paragraph'; children: InlineNode[]; position?: SourcePosition }
  | { type: 'list'; ordered: boolean; start: number; items: ListItem[]; position?: SourcePosition }
  | {
      type: 'table';
      align: TableAlign[];
      header: InlineNode[][];
      rows: InlineNode[][][];
      position?: SourcePosition;
    }
  | { type: 'code'; lang: string | null; value: string; position?: SourcePosition }
  | { type: 'blockquote'; children: BlockNode[]; position?: SourcePosition }
  | { type: 'thematicBreak'; position?: SourcePosition }
  | {
      type: 'component';
      name: string;
      props: Record<string, string>;
      children: BlockNode[];
      position?: SourcePosition;
    };

export interface ListItem {
  children: BlockNode[];
}

export interface Root {
  type: 'root';
  children: BlockNode[];
}
