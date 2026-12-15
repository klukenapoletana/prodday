import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, SlidersHorizontal } from 'lucide-react';
import { useDayPlannerCtx } from '../context/DayPlannerContext.jsx';
import NotesSubtasksPanel from './NotesSubtasksPanel.jsx';
import AttachmentsField from './AttachmentsField.jsx';
import { attachmentsOf } from '../utils/attachments.js';
import useKeyboardInset from '../hooks/useKeyboardInset.js';
import useBackClose from '../hooks/useBackClose.js';
import { revealCaret } from '../utils/textareaCaret.js';

/**
 * A note open for writing (the Notes tab, utils/notes.js), over the whole
 * screen like the task editors: its title, its text and checklist, and the
 * quick-format row (NoteFormatBar) at the bottom while the text is edited.
 *
 * The keyboard: the Android shell does not resize the page for it, so the
 * editor takes the keyboard's height off its own (useKeyboardInset) and the
 * format row sits on the keyboard. The text grows with what is typed; the body
 * scrolls, with a scrollbar, and follows the caret (utils/textareaCaret.js).
 *
 * A new note opens as a draft (`isDraft`, components/MobileNotesView.jsx),
 * the title focused: the first thing written in it, a title, text, a
 * subtask or an attachment, makes the note (`onCreate`), and every later
 * change goes to it as to any note.
 */
const MobileNoteEditor = ({ note, onClose, isDraft = false, onCreate }) => {
  const { t } = useTranslation();
  const {
    renameNote, openMobileEditTask,
    updateTaskNotes, addSubtask, toggleSubtask, deleteSubtask, updateSubtaskTitle,
    updateTaskAttachments,
    darkMode, textPrimary, textSecondary,
  } = useDayPlannerCtx();
  const keyboard = useKeyboardInset();
  const [title, setTitle] = useState(note.title || '');
  const [barTarget, setBarTarget] = useState(null);
  const bodyRef = useRef(null);
  // Set once the draft is made, and read at the call: a second change in the
  // same moment (the panel saving its text as the editor closes, after the
  // title made the note) goes to the note, whose update queues behind the
  // creation, rather than making it twice.
  const created = useRef(false);
  const isDraftNow = () => isDraft && !created.current;
  const create = (fields) => {
    created.current = true;
    onCreate?.({ title: title.trim(), ...fields });
  };
  const notesFor = (id, text, isInbox) => (isDraftNow()
    ? (text.trim() && create({ notes: text }))
    : updateTaskNotes(id, text, isInbox));
  const subtaskFor = (id, text, isInbox, extra) => (isDraftNow()
    ? create({ subtasks: [{ id: crypto.randomUUID(), title: text.trim(), completed: false, ...extra }] })
    : addSubtask(id, text, isInbox, extra));
  const attachmentsFor = (list) => (isDraftNow() ? create({ attachments: list }) : updateTaskAttachments(note.id, list, true));

  // A title changed elsewhere (sync, the settings editor) shows here while
  // the field is not being typed in.
  const titleFocused = useRef(false);
  useEffect(() => { if (!titleFocused.current) setTitle(note.title || ''); }, [note.title]);

  // Keep the caret in view: on typing, on a format button, and when the
  // keyboard opens or closes under it.
  const follow = () => {
    const el = document.activeElement;
    if (el?.tagName === 'TEXTAREA' && bodyRef.current?.contains(el)) revealCaret(el, bodyRef.current);
  };
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return undefined;
    const onEvent = () => requestAnimationFrame(follow);
    for (const type of ['input', 'click', 'keyup', 'focusin', 'dg-caret']) body.addEventListener(type, onEvent);
    return () => { for (const type of ['input', 'click', 'keyup', 'focusin', 'dg-caret']) body.removeEventListener(type, onEvent); };
  }, []);
  useEffect(() => { requestAnimationFrame(follow); }, [keyboard]);

  const saveTitle = () => {
    titleFocused.current = false;
    if (isDraftNow()) { if (title.trim()) create({}); return; }
    if (title.trim()) renameNote(note.id, title);
    else setTitle(note.title || '');
  };

  // The phone's back closes the note and stays on the Notes tab. A title still
  // being typed is kept, as leaving the field would.
  const close = () => { if (titleFocused.current) saveTitle(); onClose(); };
  useBackClose({ key: 'dgNoteEditor', onClose: close });

  const pageBg = darkMode ? 'bg-gray-900' : 'bg-white';
  return (
    <div
      className={`fixed inset-x-0 top-0 z-50 flex flex-col ${pageBg}`}
      // Below the status bar: the window runs edge to edge, and the app's
      // status-bar cover (App.jsx, z-[60]) would hide the header.
      style={{ height: `calc(100% - ${keyboard}px)`, paddingTop: 'env(safe-area-inset-top, 0px)' }}
      data-note-editor
    >
      <div className={`border-b ${darkMode ? 'border-gray-700' : 'border-stone-200'}`}>
        <div className="flex items-center justify-between px-1 pt-1">
          <button
            type="button"
            onClick={close}
            className="flex items-center gap-0.5 pl-1 pr-3 py-2 rounded-lg text-blue-500 font-medium"
            aria-label={t('common.back')}
            data-note-back
          >
            <ChevronLeft size={22} />
            {t('notes.title')}
          </button>
          {!isDraftNow() && <button
            type="button"
            // Closing pops this editor's back entry a tick later (useBackClose);
            // the settings editor opens after that, or the pop would close it.
            onClick={() => { onClose(); setTimeout(() => openMobileEditTask(note, true), 60); }}
            className={`p-2.5 rounded-lg ${textSecondary}`}
            aria-label={t('notes.settings')}
            title={t('notes.settings')}
          >
            <SlidersHorizontal size={20} />
          </button>}
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={() => { titleFocused.current = true; }}
          onBlur={saveTitle}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          // A new note starts at its title.
          autoFocus={isDraft}
          placeholder={t('notes.newNote')}
          aria-label={t('task.title')}
          className={`w-full px-4 pb-2.5 bg-transparent text-xl font-semibold outline-none ${textPrimary}`}
          data-note-title
        />
      </div>

      <div ref={bodyRef} className="note-editor-scroll flex-1 min-h-0 overflow-y-auto px-3 py-3" data-note-body>
        <div className={`h-1.5 w-12 rounded-full mb-3 ${note.color || ''}`} aria-hidden="true" />
        <NotesSubtasksPanel
          task={note}
          isInbox={true}
          darkMode={darkMode}
          updateTaskNotes={notesFor}
          addSubtask={subtaskFor}
          toggleSubtask={toggleSubtask}
          deleteSubtask={deleteSubtask}
          updateSubtaskTitle={updateSubtaskTitle}
          compact={false}
          noAutoFocus
          fullPage
          // The row is the keyboard's companion: closed with it, it goes,
          // although the text keeps the focus.
          formatBarTarget={keyboard > 0 ? barTarget : null}
        />
        <div className="mt-4 px-1">
          <AttachmentsField
            attachments={attachmentsOf(note)}
            onChange={attachmentsFor}
            darkMode={darkMode}
            textSecondary={textSecondary}
            borderClass={darkMode ? 'border-gray-600' : 'border-stone-300'}
          />
        </div>
      </div>

      <div ref={setBarTarget} />
    </div>
  );
};

export default MobileNoteEditor;
