// Startup file for cPanel "Setup Node.js App" (Passenger), which loads a CommonJS entry.
import('./scripts/start.mjs').catch((error) => {
	console.error(error);
	process.exit(1);
});
