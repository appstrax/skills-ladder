import { Extension, Mark, mergeAttributes } from '@tiptap/core';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';

import { isSafeLink, SIZE_CLASSES, SPACING_CLASSES } from '@shared/blog-html';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fontSize: {
      /** Sets the size of the selected text to one of the size classes; an empty value goes back to normal. */
      setFontSize: (size: string) => ReturnType;
    };
    lineSpacing: {
      /** Sets the line spacing of the paragraphs the selection touches; an empty value goes back to normal. */
      setLineSpacing: (spacing: string) => ReturnType;
    };
  }
}

/** Text size: wraps the text in `<span class="fs-large">` (small, large or huge), as the sanitiser allows. */
export const FontSize = Mark.create({
  name: 'fontSize',
  addAttributes() {
    return { size: { default: null } };
  },
  parseHTML() {
    return SIZE_CLASSES.map((size) => ({
      tag: `span.${size}`,
      getAttrs: () => ({ size }),
    }));
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes({ class: HTMLAttributes['size'] }), 0];
  },
  addCommands() {
    return {
      setFontSize:
        (size) =>
        ({ commands }) =>
          size ? commands.setMark(this.name, { size }) : commands.unsetMark(this.name),
    };
  },
});

/** Line spacing: a class on the paragraph, heading or code block (`ls-tight`, `ls-relaxed`, `ls-loose`). */
export const LineSpacing = Extension.create({
  name: 'lineSpacing',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading', 'codeBlock'],
        attributes: {
          spacing: {
            default: null,
            parseHTML: (el: HTMLElement) => SPACING_CLASSES.find((c) => el.classList.contains(c)) ?? null,
            renderHTML: (attrs: Record<string, unknown>) => (attrs['spacing'] ? { class: String(attrs['spacing']) } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setLineSpacing:
        (spacing) =>
        ({ tr, state, dispatch }) => {
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (['paragraph', 'heading', 'codeBlock'].includes(node.type.name)) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, spacing: spacing || null });
            }
          });
          if (dispatch) dispatch(tr);
          return true;
        },
    };
  },
});

/** What the blog editor can write: only what the sanitiser keeps. */
export const blogExtensions = (placeholder: string) => [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    horizontalRule: false,
    trailingNode: false,
    link: {
      openOnClick: false,
      autolink: false,
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow' },
      isAllowedUri: (uri) => isSafeLink(uri),
    },
  }),
  Placeholder.configure({ placeholder }),
  FontSize,
  LineSpacing,
];
