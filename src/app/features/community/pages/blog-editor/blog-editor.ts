import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  Signal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Editor } from '@tiptap/core';
import { BLOG_HTML_MAX, BLOG_TEXT_MAX, blogText, bodyToHtml, sanitizeBlogHtml } from '@shared/blog-html';
import { BLOG_MESSAGES } from '@shared/blog-rules';

import { dismissOnOutside } from '../../../../core/utils/dismiss.util';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CommunityStore } from '../../state/community.store';
import { parseTags, TITLE_MAX } from '../../utils/community.util';
import { blogExtensions } from './blog-editor.extensions';

type MenuKey = 'style' | 'size' | 'spacing';
interface ToolbarMenu {
  key: MenuKey;
  /** The accessible name of the button and of its list. */
  name: string;
  options: { value: string; label: string }[];
  value: Signal<string>;
  optionClass: (value: string) => string;
  pick: (value: string) => void;
}

/** The toolbar's on/off buttons, and the editor commands behind them. */
type Toggle = 'bold' | 'italic' | 'underline' | 'strike' | 'bulletList' | 'orderedList';

const DRAFT_PREFIX = 'skills-ladder.blog-draft';
interface Draft {
  title: string;
  tags: string;
  html: string;
}

/** The page where a blog is written: a title, a rich-text body with links, and labels. */
@Component({
  selector: 'app-blog-editor',
  imports: [RouterLink],
  templateUrl: './blog-editor.html',
  styleUrl: './blog-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BlogEditor {
  private readonly store = inject(CommunityStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);

  /** Set when editing a published blog (route /community/write/:id). */
  readonly id = input<string>();

  private readonly host = viewChild<ElementRef<HTMLElement>>('editor');
  private editor: Editor | null = null;
  private filled = false;

  readonly existing = computed(() => {
    const id = this.id();
    return id ? (this.store.posts().find((p) => p.id === id) ?? null) : null;
  });
  /** False while the blog being edited is still being fetched. */
  readonly checked = signal(false);
  /** Why this page can't be used for the post in the address, if so. */
  readonly blocked = computed(() => {
    if (!this.store.signedIn()) return 'Sign in to write a blog.';
    if (!this.id() || !this.checked()) return '';
    const p = this.existing();
    if (!p || p.kind !== 'blog') return 'That blog could not be found.';
    return this.store.canEdit(p.author) ? '' : 'You can only edit your own blogs.';
  });

  readonly title = signal('');
  readonly tags = signal('');
  readonly error = signal('');
  /** Whether the "add link" box is open. */
  readonly linkOpen = signal(false);
  readonly url = signal('');
  readonly textLength = signal(0);
  /** True while the blog is being saved. */
  readonly busy = signal(false);
  readonly saved = signal(false);

  readonly titleMax = TITLE_MAX;
  readonly textMax = BLOG_TEXT_MAX;
  readonly overLimit = computed(() => this.textLength() > BLOG_TEXT_MAX);
  readonly heading = computed(() => (this.id() ? 'Edit your blog' : 'Write a blog'));

  /** What each toolbar menu shows: the style, size and spacing where the caret is. */
  readonly styleValue = signal('p');
  readonly sizeValue = signal('');
  readonly spacingValue = signal('');
  /** Which toolbar menu is open. */
  readonly menu = signal<MenuKey | null>(null);
  /** Counts editor updates, so the on/off buttons re-read what is active. */
  private readonly tick = signal(0);

  readonly styles = [
    { value: 'p', label: 'Paragraph' },
    { value: 'h2', label: 'Heading' },
    { value: 'h3', label: 'Subheading' },
    { value: 'blockquote', label: 'Quote' },
    { value: 'pre', label: 'Code block' },
  ];
  readonly sizes = [
    { value: 'fs-small', label: 'Small' },
    { value: '', label: 'Normal' },
    { value: 'fs-large', label: 'Large' },
    { value: 'fs-huge', label: 'Huge' },
  ];
  readonly spacings = [
    { value: 'ls-tight', label: 'Tight' },
    { value: '', label: 'Normal' },
    { value: 'ls-relaxed', label: 'Relaxed' },
    { value: 'ls-loose', label: 'Loose' },
  ];

  /** The toolbar's drop-down menus, drawn by one template loop. */
  readonly menus: ToolbarMenu[] = [
    { key: 'style', name: 'Text style', options: this.styles, value: this.styleValue, optionClass: (v) => `dd-${v}`, pick: (v) => this.setStyle(v) },
    { key: 'size', name: 'Font size', options: this.sizes, value: this.sizeValue, optionClass: (v) => `dd-size-${v || 'normal'}`, pick: (v) => this.setSize(v) },
    { key: 'spacing', name: 'Line spacing', options: this.spacings, value: this.spacingValue, optionClass: () => '', pick: (v) => this.setSpacing(v) },
  ];

  /** The current choice's name, for the menu's button. */
  labelOf(menu: ToolbarMenu): string {
    return menu.options.find((o) => o.value === menu.value())?.label ?? menu.options[0].label;
  }

  private draftTimer: ReturnType<typeof setTimeout> | undefined;
  /** One draft per person, so a shared browser does not offer one writer's draft to another. */
  private get draftKey(): string {
    return `${DRAFT_PREFIX}.${this.store.meId()}`;
  }

  constructor() {
    // Fill the page when the blog being edited arrives (or its formatted text does).
    effect(() => {
      this.existing();
      this.checked();
      untracked(() => this.fill());
    });
    // The writing surface is only on the page once the user is known to be signed in, so the editor is
    // built whenever its element appears, and taken down when it goes.
    effect(() => {
      const el = this.host()?.nativeElement;
      untracked(() => {
        if (el && !this.editor) this.mount(el);
        else if (!el && this.editor) this.unmount();
      });
    });
    // The id is bound after the constructor runs, so the edit page is set up when it arrives.
    effect(() => {
      const id = this.id();
      if (!id) return;
      untracked(() => {
        this.checked.set(false);
        void this.store
          .loadBlogs()
          .then(() => this.store.loadBlogHtml(id))
          .finally(() => {
            this.checked.set(true);
            this.fill();
          });
      });
    });
    // Clicking anywhere else, or pressing Escape, closes an open toolbar menu.
    dismissOnOutside(() => !!this.menu(), () => this.menu.set(null), (el) => !!el.closest?.('.dd'));
    inject(DestroyRef).onDestroy(() => {
      // Typing in the last moments before leaving is still kept.
      if (this.draftTimer !== undefined && this.editor && !this.id()) this.saveDraft();
      clearTimeout(this.draftTimer);
      this.unmount();
    });
  }

  private mount(el: HTMLElement): void {
    this.editor = new Editor({
      element: el,
      extensions: blogExtensions('Tell your story. Use the toolbar above for headings, lists and links.'),
      editorProps: {
        attributes: { class: 'blog-content', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Blog body', spellcheck: 'true' },
        // Pasting keeps the text and the formatting we allow, and drops everything else.
        transformPastedHTML: (html) => sanitizeBlogHtml(html),
      },
      // An edit page stays read-only until the blog's text is in, so nothing typed is overwritten.
      editable: !this.id(),
      onUpdate: () => this.changed(),
      onTransaction: () => this.syncToolbar(),
    });
    this.filled = false;
    if (!this.id()) this.loadDraft();
    this.fill();
    this.updateLength();
    this.editor.commands.focus('end');
  }

  private unmount(): void {
    this.editor?.destroy();
    this.editor = null;
  }

  /** Fills the page from the blog being edited, once the blog and the editor are both there. */
  private fill(): void {
    const post = this.existing();
    if (this.filled || !this.editor || !this.id() || !post || !this.checked()) return;
    if (!post.html) {
      // The feed has the plain text only. Ask for the formatted text; the page fills when it arrives.
      void this.store.loadBlogHtml(post.id);
      return;
    }
    this.filled = true;
    this.title.set(post.title);
    this.tags.set(post.tags.join(', '));
    this.editor.commands.setContent(sanitizeBlogHtml(post.html || bodyToHtml(post.body)), { emitUpdate: false });
    this.editor.setEditable(true);
    this.updateLength();
  }

  /** Brings back the unsent draft of a new blog. */
  private loadDraft(): void {
    try {
      const d = JSON.parse(localStorage.getItem(this.draftKey) ?? 'null') as Draft | null;
      if (d && typeof d.html === 'string') {
        this.title.set(String(d.title ?? ''));
        this.tags.set(String(d.tags ?? ''));
        this.editor?.commands.setContent(sanitizeBlogHtml(d.html), { emitUpdate: false });
      }
    } catch {
      // A bad draft is ignored.
    }
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  // ---- editing commands -----------------------------------------------------------------

  /** Switches an on/off format (bold, a list, ...) for the selection. */
  toggle(format: Toggle): void {
    const chain = this.editor?.chain().focus();
    if (!chain) return;
    const commands: Record<Toggle, () => boolean> = {
      bold: () => chain.toggleBold().run(),
      italic: () => chain.toggleItalic().run(),
      underline: () => chain.toggleUnderline().run(),
      strike: () => chain.toggleStrike().run(),
      bulletList: () => chain.toggleBulletList().run(),
      orderedList: () => chain.toggleOrderedList().run(),
    };
    commands[format]();
  }

  /** Whether a format is on where the caret is (for the button's pressed look). */
  active(format: Toggle): boolean {
    this.tick();
    return !!this.editor?.isActive(format);
  }

  clearFormatting(): void {
    this.editor?.chain().focus().unsetAllMarks().run();
  }

  toggleMenu(key: MenuKey): void {
    this.menu.set(this.menu() === key ? null : key);
  }

  /** Applies a choice from an open menu and closes it. */
  pick(menu: ToolbarMenu, value: string): void {
    this.menu.set(null);
    menu.pick(value);
  }

  setStyle(value: string): void {
    const e = this.editor;
    if (!e) return;
    const chain = e.chain().focus();
    if (value === 'blockquote') {
      if (!e.isActive('blockquote')) chain.setBlockquote().run();
      return;
    }
    if (e.isActive('blockquote')) chain.lift('blockquote');
    if (value === 'h2') chain.setHeading({ level: 2 }).run();
    else if (value === 'h3') chain.setHeading({ level: 3 }).run();
    else if (value === 'pre') chain.setCodeBlock().run();
    else chain.setParagraph().run();
  }

  /** Sets the size of the selected text, or of the whole paragraph when nothing is selected. */
  setSize(value: string): void {
    const e = this.editor;
    if (!e) return;
    const { from, to, empty, $from } = e.state.selection;
    const chain = e.chain().focus();
    // A bare caret sizes its whole paragraph; either way the selection is put back afterwards.
    if (empty) chain.setTextSelection({ from: $from.start(), to: $from.end() });
    chain.setFontSize(value).setTextSelection({ from, to }).run();
  }

  /** Sets the line spacing of every paragraph the selection touches (or the one with the caret). */
  setSpacing(value: string): void {
    this.editor?.chain().focus().setLineSpacing(value).run();
  }

  /** What the menus and buttons show: the style, size and spacing where the caret is. */
  private syncToolbar(): void {
    const e = this.editor;
    if (!e) return;
    this.tick.update((n) => n + 1);
    this.styleValue.set(
      e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : e.isActive('blockquote') ? 'blockquote' : e.isActive('codeBlock') ? 'pre' : 'p'
    );
    this.sizeValue.set((e.getAttributes('fontSize')['size'] as string | undefined) ?? '');
    this.spacingValue.set((e.state.selection.$from.parent.attrs['spacing'] as string | null) ?? '');
  }

  toggleLink(): void {
    this.url.set('');
    this.error.set('');
    this.linkOpen.set(!this.linkOpen());
    if (this.linkOpen()) {
      afterNextRender(
        () => this.host()?.nativeElement.parentElement?.querySelector<HTMLInputElement>('.panel input')?.focus(),
        { injector: this.injector }
      );
    }
  }

  applyLink(): void {
    const value = this.url().trim();
    if (!/^(https?:\/\/|mailto:)/i.test(value)) {
      this.error.set('A link must start with https://, http:// or mailto:');
      return;
    }
    const chain = this.editor?.chain().focus();
    if (!chain) return;
    if (this.editor!.state.selection.empty) {
      chain.insertContent({ type: 'text', text: value, marks: [{ type: 'link', attrs: { href: value } }] }).run();
    } else {
      chain.setLink({ href: value }).run();
    }
    this.error.set('');
    this.linkOpen.set(false);
  }

  // ---- saving ---------------------------------------------------------------------------

  /** The editor changed: keep the count up to date and the draft saved. */
  changed(): void {
    this.updateLength();
    this.saved.set(false);
    if (this.id()) return;
    clearTimeout(this.draftTimer);
    this.draftTimer = setTimeout(() => this.saveDraft(), 800);
  }

  private html(): string {
    return this.editor?.getHTML() ?? '';
  }

  private updateLength(): void {
    this.textLength.set(blogText(this.html()).length);
  }

  private saveDraft(): void {
    const html = this.html();
    try {
      if (!this.title().trim() && !blogText(html)) {
        localStorage.removeItem(this.draftKey);
        return;
      }
      localStorage.setItem(this.draftKey, JSON.stringify({ title: this.title(), tags: this.tags(), html } satisfies Draft));
      this.saved.set(true);
    } catch {
      // Storage is full: the draft is only kept while this page is open.
    }
  }

  async publish(): Promise<void> {
    if (this.busy()) return;
    const html = sanitizeBlogHtml(this.html());
    if (html.length > BLOG_HTML_MAX) {
      this.error.set(BLOG_MESSAGES.htmlLong);
      return;
    }
    const input = { title: this.title().trim(), html, tags: parseTags(this.tags()) };
    const id = this.id();
    this.busy.set(true);
    this.error.set('');
    const error = id ? await this.store.updateBlog(id, input) : await this.store.publishBlog(input);
    this.busy.set(false);
    if (error) {
      this.error.set(error);
      return;
    }
    clearTimeout(this.draftTimer);
    if (!id) localStorage.removeItem(this.draftKey);
    this.toast.show(id ? 'Blog updated' : 'Blog published');
    void this.router.navigateByUrl('/community');
  }

  discard(): void {
    clearTimeout(this.draftTimer);
    if (!this.id()) localStorage.removeItem(this.draftKey);
    void this.router.navigateByUrl('/community');
  }
}
