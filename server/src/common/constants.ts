export const COMPLAINT_REASONS = [
  'INACCURATE_DATA',
  'FAKE_DOCUMENT',
  'PHOTO_MISMATCH',
  'OFFENSIVE_CONTENT',
  'SPAM',
  'OTHER',
] as const;

export const COMPLAINT_REASON_LABELS: Record<string, string> = {
  INACCURATE_DATA: 'Недостоверные сведения',
  FAKE_DOCUMENT: 'Поддельный документ',
  PHOTO_MISMATCH: 'Фото не соответствует питомцу',
  OFFENSIVE_CONTENT: 'Оскорбительное содержимое',
  SPAM: 'Спам',
  OTHER: 'Другое',
};

export const FLAG_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED'] as const;
