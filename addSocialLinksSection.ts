import prisma from './src/db';

async function addSocialLinksSectionToAllTemplates() {
  const templates = await prisma.template.findMany({
    select: { id: true, json_config: true }
  });

  for (const template of templates) {
    const config = template.json_config as any;
    const sections = config.pages.home.sections;

    // Check if SocialLinks already exists (avoid duplicates)
    const exists = sections.some((s: any) => s.type === 'SocialLinks');
    if (exists) {
      console.log(`⏭️ SocialLinks already exists in template ${template.id}`);
      continue;
    }

    // Insert before the last section (usually Footer)
    const insertIndex = Math.max(0, sections.length - 1);
    const newSection = {
      type: 'SocialLinks',
      props: {
        links: '{{social_links}}',
      },
    };
    sections.splice(insertIndex, 0, newSection);

    await prisma.template.update({
      where: { id: template.id },
      data: { json_config: config },
    });
    console.log(`✅ Added SocialLinks to template ${template.id}`);
  }
}

addSocialLinksSectionToAllTemplates();