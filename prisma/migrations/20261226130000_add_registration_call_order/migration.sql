ALTER TABLE "Registration" ADD COLUMN "callOrder" INTEGER;

-- CreateIndex
CREATE INDEX "Registration_categoryId_callOrder_idx" ON "Registration"("categoryId", "callOrder");
