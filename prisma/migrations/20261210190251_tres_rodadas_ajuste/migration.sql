-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "brandName" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "clientEmail" TEXT,
    "token" TEXT NOT NULL,
    "clientAccess" BOOLEAN NOT NULL DEFAULT true,
    "notifyClient" BOOLEAN NOT NULL DEFAULT true,
    "stage" TEXT NOT NULL DEFAULT 'briefing',
    "dueDate" DATETIME,
    "designerId" TEXT,
    "briefing" TEXT,
    "briefingAt" DATETIME,
    "moodSentAt" DATETIME,
    "presentation" TEXT,
    "publishedAt" DATETIME,
    "proposalSentAt" DATETIME,
    "decision" TEXT,
    "decisionNote" TEXT,
    "decisionAt" DATETIME,
    "roundsIncluded" INTEGER NOT NULL DEFAULT 3,
    "roundsUsed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Project_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "Designer" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("brandName", "briefing", "briefingAt", "clientAccess", "clientEmail", "clientName", "createdAt", "decision", "decisionAt", "decisionNote", "designerId", "dueDate", "id", "moodSentAt", "notifyClient", "presentation", "proposalSentAt", "publishedAt", "roundsIncluded", "roundsUsed", "stage", "token", "updatedAt") SELECT "brandName", "briefing", "briefingAt", "clientAccess", "clientEmail", "clientName", "createdAt", "decision", "decisionAt", "decisionNote", "designerId", "dueDate", "id", "moodSentAt", "notifyClient", "presentation", "proposalSentAt", "publishedAt", "roundsIncluded", "roundsUsed", "stage", "token", "updatedAt" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE UNIQUE INDEX "Project_token_key" ON "Project"("token");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Projetos que estavam no padrão antigo (2 rodadas) passam a ter 3
UPDATE "Project" SET "roundsIncluded" = 3 WHERE "roundsIncluded" = 2;
