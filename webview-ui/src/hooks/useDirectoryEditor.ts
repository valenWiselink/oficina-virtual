import { useCallback, useEffect, useRef, useState } from 'react';

import type { DirectoryModalValues } from '../components/DirectoryModal.js';
import { transport } from '../transport/index.js';
import type { Directory, DirectorySaved } from './useExtensionMessages.js';

/** A Directory mutation waiting for the host's answer: a save is answered by
 *  its own ack (directorySaved), a delete by the rebroadcast list. */
type PendingDirectoryMutation = { kind: 'save' } | { kind: 'remove' };

interface DirectoryEditorInputs {
  directories: Directory[];
  directoryRejection: { reason: string } | null;
  directorySaved: DirectorySaved | null;
}

/**
 * The Directory modal's state and its round trips with the host (the launch
 * drawer's + and pencil, on both shells).
 *
 * The host owns validation, so a mutation is a round trip: send, then wait.
 * A save succeeds on its ack, directorySaved, which carries the entry as the
 * host stored it. A delete
 * succeeds on the rebroadcast Directory list. directoryRejected is the failure
 * signal for both. pendingDirectorySaveRef is what distinguishes "our mutation
 * came back" from the list simply loading (or another office's ack).
 */
export function useDirectoryEditor({
  directories,
  directoryRejection,
  directorySaved,
}: DirectoryEditorInputs) {
  const [directoryModal, setDirectoryModal] = useState<{
    open: boolean;
    editing: Directory | null;
  }>({ open: false, editing: null });
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const pendingDirectorySaveRef = useRef<PendingDirectoryMutation | null>(null);

  const finishMutation = useCallback(() => {
    pendingDirectorySaveRef.current = null;
    setDirectoryModal({ open: false, editing: null });
    setDirectoryError(null);
  }, []);

  // A save's ack.
  useEffect(() => {
    if (directorySaved === null || pendingDirectorySaveRef.current?.kind !== 'save') return;
    finishMutation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directorySaved]);

  // A delete's answer is the rebroadcast list.
  useEffect(() => {
    if (pendingDirectorySaveRef.current?.kind !== 'remove') return;
    finishMutation();
  }, [directories, finishMutation]);

  useEffect(() => {
    if (directoryRejection === null || pendingDirectorySaveRef.current === null) return;
    pendingDirectorySaveRef.current = null;
    setDirectoryError(directoryRejection.reason);
  }, [directoryRejection]);

  const handleAddDirectory = useCallback(() => {
    setDirectoryError(null);
    setDirectoryModal({ open: true, editing: null });
    // Asked per opening, not once at boot: the answer is whatever sessions are
    // on disk right now, minus the Directories that exist right now.
    transport.send({ type: 'requestDirectorySuggestions' });
  }, []);

  const handleEditDirectory = useCallback((directory: Directory) => {
    setDirectoryError(null);
    setDirectoryModal({ open: true, editing: directory });
    transport.send({ type: 'requestDirectorySuggestions' });
  }, []);

  const handleCloseDirectoryModal = useCallback(() => {
    pendingDirectorySaveRef.current = null;
    setDirectoryModal({ open: false, editing: null });
    setDirectoryError(null);
  }, []);

  const handleSubmitDirectory = useCallback(
    (values: DirectoryModalValues) => {
      const editing = directoryModal.editing;
      pendingDirectorySaveRef.current = { kind: 'save' };
      setDirectoryError(null);
      transport.send({
        type: 'saveDirectory',
        name: values.name,
        path: values.path,
        // Identifies the entry being edited, so a re-pointed path replaces it
        // instead of adding a second Directory.
        ...(editing ? { previousPath: editing.path } : {}),
      });
    },
    [directoryModal.editing],
  );

  const handleDeleteDirectory = useCallback(() => {
    const editing = directoryModal.editing;
    if (!editing) return;
    pendingDirectorySaveRef.current = { kind: 'remove' };
    transport.send({ type: 'removeDirectory', path: editing.path });
  }, [directoryModal.editing]);

  return {
    modal: directoryModal,
    error: directoryError,
    add: handleAddDirectory,
    edit: handleEditDirectory,
    close: handleCloseDirectoryModal,
    submit: handleSubmitDirectory,
    remove: handleDeleteDirectory,
  };
}
