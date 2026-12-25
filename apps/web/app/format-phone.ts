export function formatPhone(phone: string) {
  return phone.replace(/^(55)?(\d{2})(\d{4,5})(\d{4})$/, (_, country, area, first, last) =>
    `${country ? "+55 " : ""}(${area}) ${first}-${last}`,
  );
}
