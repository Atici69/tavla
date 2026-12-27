/** Testlerde `cloudflare:workers` yerine kullanılır: sunucu sınıfları Node'da kurulabilsin diye. */
export class DurableObject<Env = unknown> {
  constructor(protected ctx: unknown, protected env: Env) {}
}
