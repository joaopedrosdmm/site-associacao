import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
	testDir: 'tests/e2e',
	fullyParallel: false,
	workers: 1,
	timeout: 90000,
	expect: { timeout: 10000 },
	reporter: 'list',
	outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? 'test-results',
	use: {
		baseURL: 'http://localhost:5174',
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'npm run dev -- --port 5174',
		url: 'http://localhost:5174/api/health',
		reuseExistingServer: false,
		env: {
			BETTER_AUTH_URL: 'http://localhost:5174',
			DATABASE_URL: process.env.DATABASE_URL!,
			MAIL_TRANSPORT: 'local'
		},
		timeout: 60000
	}
});
