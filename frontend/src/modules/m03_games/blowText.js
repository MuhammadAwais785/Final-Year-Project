// Child-facing text for the blow-the-balloon game, one set per language (BR-3). Positive wording only (BR-12).
export const BLOW_TEXT = {
  en: {
    title: 'Blow the balloon',
    ask: 'Take a big breath and blow!',
    pop: 'Pop! Great blowing!',
    balloonOf: (n, total) => `Balloon ${n} of ${total}`,
    noMic: 'Please ask a grown-up to turn on the microphone, then we can play.',
    retry: 'Try again',
    summary: (n) => `You popped ${n} ${n === 1 ? 'balloon' : 'balloons'}!`,
    playAgain: 'Play again',
    done: 'Done',
    exit: 'Grown-ups: hold to exit',
  },
  ur: {
    title: 'غبارہ پھلائیں',
    ask: 'گہری سانس لیں اور پھونکیں!',
    pop: 'پھٹ گیا! شاباش!',
    balloonOf: (n, total) => `غبارہ ${total} میں سے ${n}`,
    noMic: 'براہِ کرم کسی بڑے سے مائیکروفون آن کروائیں، پھر ہم کھیلیں گے۔',
    retry: 'دوبارہ کوشش کریں',
    summary: (n) => `آپ نے ${n} ${n === 1 ? 'غبارہ' : 'غبارے'} پھلائے!`,
    playAgain: 'دوبارہ کھیلیں',
    done: 'ختم',
    exit: 'والدین: باہر نکلنے کے لیے دبا کر رکھیں',
  },
};
