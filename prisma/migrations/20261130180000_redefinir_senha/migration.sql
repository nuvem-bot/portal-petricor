-- Esqueci a senha: link de uso único, guardado só como hash, com validade
ALTER TABLE "Designer" ADD COLUMN "resetHash" TEXT;
ALTER TABLE "Designer" ADD COLUMN "resetExpires" DATETIME;
