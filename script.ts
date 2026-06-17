import prisma from './src/db';

async function addSocialLinksToAllTemplates() {
  const templates = await prisma.template.findMany({
    select: { id: true, demo_data: true }
  });

  for (const template of templates) {
    const demo = (template.demo_data as any) || {};
    if (!demo.social_links) {
      demo.social_links = {
        instagram: 'https://instagram.com/',
        facebook: 'https://facebook.com/',
        tiktok: 'https://tiktok.com/',
        twitter: 'https://twitter.com/',
      };
      await prisma.template.update({
        where: { id: template.id },
        data: { demo_data: demo },
      });
      console.log(`✅ Added social_links to template ${template.id}`);
    }
  }
}

addSocialLinksToAllTemplates();