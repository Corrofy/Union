// Which of a job's moves are news (job_news), apart from its jobs' machine (jobs.ts): the menu-bar helper
// notifies the same ones.

/** Whether a job now `state` is a notification (job_news): needing them or failed. */
export const jobTold = (state: string, news: unknown) => news !== "off" && (state === "needs you" || state === "failed")
