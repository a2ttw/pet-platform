export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Ожидает проверки',
  CONFIRMED: 'Подтверждено',
  REJECTED: 'Отклонено',
  PUBLISHED: 'Опубликована',
  DRAFT: 'Черновик',
  VISIBLE: 'Виден',
  HIDDEN: 'Скрыт',
};

export const statusClass = (status: string | null): string => {
  if (status === 'CONFIRMED' || status === 'PUBLISHED') return 'badge';
  if (status === 'REJECTED' || status === 'HIDDEN') return 'badge rejected';
  return 'badge pending';
};
