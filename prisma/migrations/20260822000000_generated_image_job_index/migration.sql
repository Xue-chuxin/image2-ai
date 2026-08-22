-- GeneratedImage.jobId 外键缺少索引（Postgres 不会自动为外键建索引），
-- 任务详情关联加载与级联删除会全表扫描。
CREATE INDEX IF NOT EXISTS "GeneratedImage_jobId_idx" ON "GeneratedImage"("jobId");
