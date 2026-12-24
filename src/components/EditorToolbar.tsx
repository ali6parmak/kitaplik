import type { ReactNode } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import { FONT_SIZES, WRITER_FONTS } from '../../shared/types';
import { ColorControl } from './ColorControl';
import { t } from '../lib/i18n';


interface ToolButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
}

function ToolButton({ label, onClick, children, pressed, disabled }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`tool-btn ${pressed ? 'is-active' : ''}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

/** Font family strings differ only in quote style between TipTap and the DOM. */
function normalizeFontFamily(value: string): string {
  return value.replace(/["']/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function EditorToolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const textStyle = current.getAttributes('textStyle');
      const highlightAttributes = current.getAttributes('highlight');
      const alignCenter = current.isActive({ textAlign: 'center' });
      const alignRight = current.isActive({ textAlign: 'right' });

      return {
        bold: current.isActive('bold'),
        italic: current.isActive('italic'),
        underline: current.isActive('underline'),
        strike: current.isActive('strike'),
        bulletList: current.isActive('bulletList'),
        orderedList: current.isActive('orderedList'),
        blockquote: current.isActive('blockquote'),
        alignLeft: !alignCenter && !alignRight,
        alignCenter,
        alignRight,
        block: current.isActive('heading', { level: 2 })
          ? 'h2'
          : current.isActive('heading', { level: 3 })
            ? 'h3'
            : 'p',
        fontFamily: typeof textStyle.fontFamily === 'string' ? textStyle.fontFamily : '',
        fontSize: typeof textStyle.fontSize === 'string' ? textStyle.fontSize : '',
        color: typeof textStyle.color === 'string' ? textStyle.color : null,
        highlight:
          current.isActive('highlight') && typeof highlightAttributes.color === 'string'
            ? highlightAttributes.color
            : null,
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });

  const matchedFont = WRITER_FONTS.find(
    (font) => normalizeFontFamily(font.css) === normalizeFontFamily(state.fontFamily),
  );
  const fontSelectValue = matchedFont ? matchedFont.css : state.fontFamily;
  const fontFamilyOptions: { value: string; label: string }[] = WRITER_FONTS.map((font) => ({
    value: font.css,
    label: font.label,
  }));
  if (state.fontFamily && !matchedFont) {
    fontFamilyOptions.push({
      value: state.fontFamily,
      label: state.fontFamily.length > 22 ? t("Özel yazı tipi") : state.fontFamily,
    });
  }

  const fontSizeOptions: { value: string; label: string }[] = FONT_SIZES.map((size) => ({
    value: `${size}px`,
    label: `${size} px`,
  }));
  if (state.fontSize && !fontSizeOptions.some((option) => option.value === state.fontSize)) {
    fontSizeOptions.push({ value: state.fontSize, label: state.fontSize });
  }

  return (
    <div className="editor-toolbar" role="toolbar" aria-label={t("Yazım araçları")}>
      <div className="tool-group">
        <label className="tool-select-wrap tool-select-wrap--block">
          <span className="sr-only">{t("Paragraf biçimi")}</span>
          <select
            className="tool-select"
            value={state.block}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'h2') editor.chain().focus().setHeading({ level: 2 }).run();
              else if (value === 'h3') editor.chain().focus().setHeading({ level: 3 }).run();
              else editor.chain().focus().setParagraph().run();
            }}
            aria-label={t("Paragraf biçimi")}
            title={t("Paragraf biçimi")}
          >
            <option value="p">{t("Paragraf")}</option>
            <option value="h2">{t("Başlık")}</option>
            <option value="h3">{t("Alt başlık")}</option>
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>

        <label className="tool-select-wrap tool-select-wrap--font">
          <span className="sr-only">{t("Yazı tipi")}</span>
          <select
            className="tool-select"
            value={fontSelectValue}
            onChange={(event) => {
              const value = event.target.value;
              if (value) editor.chain().focus().setFontFamily(value).run();
              else editor.chain().focus().unsetFontFamily().run();
            }}
            aria-label={t("Yazı tipi")}
            title={t("Yazı tipi")}
          >
            <option value="">{t("Yazı tipi")}</option>
            {fontFamilyOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>

        <label className="tool-select-wrap tool-select-wrap--size">
          <span className="sr-only">{t("Punto büyüklüğü")}</span>
          <select
            className="tool-select"
            value={state.fontSize}
            onChange={(event) => {
              const value = event.target.value;
              if (value) editor.chain().focus().setFontSize(value).run();
              else editor.chain().focus().unsetFontSize().run();
            }}
            aria-label={t("Punto büyüklüğü")}
            title={t("Punto büyüklüğü")}
          >
            <option value="">{t("Punto")}</option>
            {fontSizeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>
      </div>

      <span className="tool-divider" aria-hidden="true" />

      <div className="tool-group">
        <ColorControl
          kind="text"
          value={state.color}
          onSelect={(color) => editor.chain().focus().setColor(color).run()}
          onReset={() => editor.chain().focus().unsetColor().run()}
        />
        <ColorControl
          kind="highlight"
          value={state.highlight}
          onSelect={(color) => editor.chain().focus().setHighlight({ color }).run()}
          onReset={() => editor.chain().focus().unsetHighlight().run()}
        />
      </div>

      <span className="tool-divider" aria-hidden="true" />

      <div className="tool-group">
        <ToolButton
          label={t("Kalın (Ctrl+B)")}
          pressed={state.bold}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={16} />
        </ToolButton>
        <ToolButton
          label={t("İtalik (Ctrl+I)")}
          pressed={state.italic}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={16} />
        </ToolButton>
        <ToolButton
          label={t("Altı çizili (Ctrl+U)")}
          pressed={state.underline}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline size={16} />
        </ToolButton>
        <ToolButton
          label={t("Üstü çizili")}
          pressed={state.strike}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={16} />
        </ToolButton>
      </div>

      <span className="tool-divider" aria-hidden="true" />

      <div className="tool-group">
        <ToolButton
          label={t("Sola hizala")}
          pressed={state.alignLeft}
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        >
          <AlignLeft size={16} />
        </ToolButton>
        <ToolButton
          label={t("Ortala")}
          pressed={state.alignCenter}
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        >
          <AlignCenter size={16} />
        </ToolButton>
        <ToolButton
          label={t("Sağa hizala")}
          pressed={state.alignRight}
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        >
          <AlignRight size={16} />
        </ToolButton>
      </div>

      <span className="tool-divider" aria-hidden="true" />

      <div className="tool-group">
        <ToolButton
          label={t("Madde listesi")}
          pressed={state.bulletList}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={17} />
        </ToolButton>
        <ToolButton
          label={t("Numaralı liste")}
          pressed={state.orderedList}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={17} />
        </ToolButton>
        <ToolButton
          label={t("Alıntı")}
          pressed={state.blockquote}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote size={16} />
        </ToolButton>
      </div>

      <span className="tool-divider" aria-hidden="true" />

      <div className="tool-group tool-group--end">
        <ToolButton
          label={t("Geri al (Ctrl+Z)")}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!state.canUndo}
        >
          <Undo2 size={17} />
        </ToolButton>
        <ToolButton
          label={t("Yinele (Ctrl+Shift+Z)")}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!state.canRedo}
        >
          <Redo2 size={17} />
        </ToolButton>
      </div>
    </div>
  );
}
