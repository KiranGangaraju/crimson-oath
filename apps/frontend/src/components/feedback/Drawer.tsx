'use client';

import { Modal, type ModalProps } from './Modal';

/** Side sheet for longer forms and detail views; shares Modal's accessibility behaviour. */
export function Drawer(props: Omit<ModalProps, 'variant' | 'size'>) {
  return <Modal {...props} variant="drawer" />;
}
