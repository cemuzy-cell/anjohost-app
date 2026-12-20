/** Translates sign-in service errors into clear Portuguese messages for the team. */
export function authErrorMessage(e: unknown): string {
  const err = e as { code?: string; message?: string } | null;
  const code = err?.code ?? "";
  const msg = err?.message ?? "";
  switch (code) {
    case "current_password_required":
      return "Informe sua senha atual para trocar a senha.";
    case "invalid_credentials":
    case "current_password_invalid":
      return "Senha atual incorreta.";
    case "same_password":
      return "A nova senha precisa ser diferente da atual.";
    case "weak_password":
      return "Essa senha é fraca ou muito comum. Use letras, números e símbolos, com no mínimo 8 caracteres.";
    case "email_exists":
    case "user_already_exists":
      return "Esse e-mail já está em uso por outra pessoa.";
    case "email_address_invalid":
      return "E-mail inválido.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
    case "reauthentication_needed":
    case "session_expired":
    case "session_not_found":
      return "Sua sessão expirou. Saia e entre de novo para continuar.";
  }
  if (/current password/i.test(msg)) return "Senha atual incorreta.";
  if (/weak|easy to guess|pwned/i.test(msg)) return "Essa senha é fraca ou muito comum. Use letras, números e símbolos, com no mínimo 8 caracteres.";
  if (/different from the old/i.test(msg)) return "A nova senha precisa ser diferente da atual.";
  if (/already been registered|already exists/i.test(msg)) return "Esse e-mail já está em uso por outra pessoa.";
  if (/rate limit/i.test(msg)) return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  return msg || "Não foi possível concluir. Tente novamente.";
}
