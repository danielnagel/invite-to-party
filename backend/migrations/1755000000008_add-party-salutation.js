export const shorthands = undefined;

// Party-wide replacement for the "Hello"/"Hallo" in front of the guest's
// name on the invite page (e.g. "Moin", "Dear"). Nullable: without one the
// frontend keeps its localized default greeting.
export const up = (pgm) => {
  pgm.addColumns('parties', {
    salutation: {
      type: 'text',
    },
  });
};

export const down = (pgm) => {
  pgm.dropColumns('parties', ['salutation']);
};
