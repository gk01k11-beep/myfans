import puppeteer from 'puppeteer';
import { MyfansCreator, CreatorStats } from '../../types/myfans';

const MYFANS_BASE_URL = 'https://myfans.jp';
const RANKING_URL = 'https://myfans.jp/ranking/creators?term=daily';

export async function scrapeMyfansRankings(): Promise<MyfansCreator[]> {
    const browser = await puppeteer.launch({
        headless: "new",
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage();

    try {
        // 1. Visit Homepage to handle Age Verification
        console.log("Navigating to homepage for age check...");
        await page.goto(MYFANS_BASE_URL, { waitUntil: 'networkidle2' });

        // Try to click the 18+ toggle if it exists
        try {
            // Selector: header button.MuiButton-root.bg-transparent (The gender/age toggle)
            const toggleSelector = 'header button.MuiButton-root.bg-transparent';
            const toggleBtn = await page.$(toggleSelector);

            if (toggleBtn) {
                await toggleBtn.click();

                // Wait for modal and click "Apply" (Confirmed as "General Adult")
                // Selector: div.MuiDialog-root button.MuiButton-containedPrimary
                const confirmSelector = 'div.MuiDialog-root button.MuiButton-containedPrimary';
                await page.waitForSelector(confirmSelector, { timeout: 3000 });
                await page.click(confirmSelector);
                console.log("Age verification passed via UI interaction.");

                // Wait for navigation or reload
                await page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => { });
            }
        } catch (e) {
            console.log("Age verification step skipped or failed (might already be cookied or selector conflict):", e);
        }

        // 2. Go to Ranking Page directly
        console.log("Navigating to ranking page...");
        await page.goto(RANKING_URL, { waitUntil: 'networkidle2' });

        const listSelector = 'main div.flex.flex-col.gap-4';
        await page.waitForSelector(listSelector, { timeout: 10000 }).catch(() => console.log('Ranking list not found'));

        // 3. Extract Data
        const creators = await page.evaluate(() => {
            // Selector for individual ranking items: a.flex.flex-1.items-center...
            const rows = document.querySelectorAll('a.flex.flex-1.items-center.justify-between');
            const results: any[] = [];

            rows.forEach((row) => {
                const nameEl = row.querySelector('div.flex.flex-col > div:first-child');
                const rankEl = row.querySelector('div:first-child > div');
                const followerEl = row.querySelector('div.flex.items-center.gap-1.text-xs');

                // Extract URL from the row itself (it is an anchor)
                const href = row.getAttribute('href');

                if (nameEl && href) {
                    const rankText = rankEl ? rankEl.textContent?.trim() : '0';
                    const rank = parseInt(rankText || '0', 10);

                    // Parse Stats (Hearts/Followers)
                    // Follower text usually "1.5K" or similar
                    const followers = followerEl ? followerEl.textContent?.trim() || '0' : '0';

                    results.push({
                        rank,
                        name: nameEl.textContent?.trim() || 'Unknown',
                        userId: href.split('/').pop() || '',
                        profileUrl: `https://myfans.jp${href}`,
                        categoryTags: [], // Not visible in simple list
                        stats: {
                            hearts: '0',
                            followers: followers
                        }
                    });
                }
            });
            return results;
        });

        return creators;
    } catch (error) {
        console.error("Scraping failed:", error);
        return [];
    } finally {
        await browser.close();
    }
}
