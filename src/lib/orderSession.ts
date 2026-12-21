/** Permanent server ids: MFF-YYYYMMDD-NNNN. Temporary offline ids carry a T and are never "received". */
export const isPermanentOrderId = (id: string) => /^MFF-\d{8}-\d{4,}$/.test(id);
