import { useRef } from 'react';
import { Keyboard } from 'react-native';
import { spacing } from '../../theme';

// Show the whole set of inputs if it fits. With a taller form, keep the focused
// label and input in view and use the remaining space for the following fields.
export function registrationOffset(cardY, viewport, focused, last) {
  const top = cardY + focused.y - spacing.md;
  const bottom = cardY + last.y + last.height + spacing.md;
  return Math.max(0, Math.min(top, bottom - viewport));
}

export default function useRegistrationKeyboard(enabled) {
  const scroll = useRef(null);
  const email = useRef(null);
  const password = useRef(null);
  const confirm = useRef(null);
  const layout = useRef({ fields: {}, active: null });

  const reveal = () => {
    const { fields, active, viewport, cardY } = layout.current;
    if (!enabled || !active || !viewport || cardY == null || !fields[active] || !fields.confirm) return;
    if (!Keyboard.isVisible()) return;
    scroll.current?.scrollTo({
      y: registrationOffset(cardY, viewport, fields[active], fields.confirm),
      animated: true,
    });
  };

  const field = (name, ref, next) => enabled ? {
    ref,
    onFieldLayout: ({ nativeEvent }) => {
      layout.current.fields[name] = nativeEvent.layout;
      if (name === 'confirm' || layout.current.active === name) reveal();
    },
    onFocus: () => { layout.current.active = name; reveal(); },
    onBlur: () => { if (layout.current.active === name) layout.current.active = null; },
    returnKeyType: next ? 'next' : 'done',
    submitBehavior: next ? 'submit' : 'blurAndSubmit',
    onSubmitEditing: next ? () => next.current?.focus() : undefined,
  } : {};

  return {
    scrollProps: {
      ref: scroll,
      onLayout: ({ nativeEvent }) => { layout.current.viewport = nativeEvent.layout.height; reveal(); },
      onKeyboardDidShow: reveal,
    },
    onCardLayout: ({ nativeEvent }) => { layout.current.cardY = nativeEvent.layout.y; reveal(); },
    name: field('name', undefined, email),
    email: field('email', email, password),
    password: field('password', password, confirm),
    confirm: field('confirm', confirm),
  };
}
