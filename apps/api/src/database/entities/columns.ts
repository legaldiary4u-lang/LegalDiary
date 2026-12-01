// Every column states its type explicitly; nothing is inferred from TypeScript metadata.
export const id = { type: 'varchar', length: 191 } as const;
export const text = { type: 'varchar', length: 191 } as const;
export const optionalText = { ...text, nullable: true } as const;
export const timestamp = { type: 'datetime', precision: 3 } as const;
export const createdAt = { ...timestamp, default: () => 'CURRENT_TIMESTAMP(3)' } as const;
export const updatedAt = { ...createdAt, onUpdate: 'CURRENT_TIMESTAMP(3)' } as const;
