import { NextFunction, Request, Response, RequestHandler } from 'express';
import * as jose from 'jose';
import { supabase } from '../lib/supabase';
import { AuthedRequest } from '../types/auth';

const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();

/** Chave derivada do JWT Secret do projeto (Dashboard → Settings → API → JWT Secret). */
const jwtVerificationKey = jwtSecret ? new TextEncoder().encode(jwtSecret) : null;

/** Chaves públicas do projeto (ES256/RS256). Uma chave nova é buscada na hora, pelo `kid`. */
const jwks = process.env.SUPABASE_URL
  ? jose.createRemoteJWKSet(
      new URL(`${process.env.SUPABASE_URL.trim().replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`),
      { cacheMaxAge: 24 * 60 * 60 * 1000 }
    )
  : null;
/** Busca as chaves ao subir, para a primeira chamada não esperar por elas. */
void jwks?.reload().catch(() => {});

type LocalCheck = { status: 'valid'; userId: string } | { status: 'invalid' } | { status: 'unknown' };

function fromPayload(payload: jose.JWTPayload): LocalCheck {
  return payload.sub ? { status: 'valid', userId: payload.sub } : { status: 'invalid' };
}

/**
 * Valida o JWT sem consultar o Supabase a cada request. `unknown` = não dá para decidir aqui
 * (sem chave para o algoritmo, JWKS fora do ar): quem decide é o Supabase.
 */
async function checkJwtLocally(token: string): Promise<LocalCheck> {
  let alg: string | undefined;
  try {
    alg = jose.decodeProtectedHeader(token).alg;
  } catch {
    return { status: 'invalid' };
  }

  try {
    if (alg === 'HS256' && jwtVerificationKey) {
      const { payload } = await jose.jwtVerify(token, jwtVerificationKey, { algorithms: ['HS256'] });
      return fromPayload(payload);
    }
    if ((alg === 'ES256' || alg === 'RS256') && jwks) {
      const { payload } = await jose.jwtVerify(token, jwks, {
        algorithms: ['ES256', 'RS256'],
        audience: 'authenticated',
      });
      return fromPayload(payload);
    }
  } catch (error) {
    if (
      error instanceof jose.errors.JWTExpired ||
      error instanceof jose.errors.JWSSignatureVerificationFailed
    ) {
      return { status: 'invalid' };
    }
  }
  return { status: 'unknown' };
}

export const requireAuth: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (req.method === 'OPTIONS') {
    next();
    return;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }

  const token = header.slice(7);

  const local = await checkJwtLocally(token);
  if (local.status === 'valid') {
    (req as AuthedRequest).userId = local.userId;
    next();
    return;
  }
  if (local.status === 'invalid') {
    res.status(401).json({ error: 'Sessão inválida ou expirada' });
    return;
  }

  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada' });
    return;
  }

  (req as AuthedRequest).userId = data.user.id;
  next();
};
