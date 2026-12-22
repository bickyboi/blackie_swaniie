const fs = require('fs');

const content = fs.readFileSync('index.html', 'utf8');

const navViews = [...content.matchAll(/data-view="([^"]+)"/g)].map(m => m[1]);
console.log('Sidebar & Nav data-views:', [...new Set(navViews)]);

const sectionIds = [...content.matchAll(/id="view-([^"]+)"/g)].map(m => m[1]);
console.log('Section view-IDs:', [...new Set(sectionIds)]);

// Check if any nav data-view is missing a corresponding section ID
let missing = 0;
const uniqueNavs = [...new Set(navViews)];
uniqueNavs.forEach(nav => {
  if (!sectionIds.includes(nav)) {
    console.error(`MISSING VIEW SECTION FOR: "${nav}"`);
    missing++;
  } else {
    console.log(`✓ MATCH: "${nav}" has section #view-${nav}`);
  }
});
if (missing > 0) process.exit(1);
