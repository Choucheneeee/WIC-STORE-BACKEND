import prisma from './src/db';

async function addOpeningHoursToAllTemplates() {
  const templates = await prisma.template.findMany({
    select: { id: true, json_config: true, demo_data: true }
  });

  for (const template of templates) {
    const config = template.json_config as any;
    const sections = config.pages.home.sections;

    // Find index where to insert: after Navbar/Header, or before Footer
    let insertIndex = sections.length; // default at end
    // Try to find a good spot: after the last section that isn't Footer
    for (let i = sections.length - 1; i >= 0; i--) {
      if (!sections[i].type.includes('Footer')) {
        insertIndex = i + 1;
        break;
      }
    }

    // Insert OpeningHours section
    const newSection = {
      type: 'OpeningHours',
      props: {
        hours: '{{opening_hours}}',
      },
    };
    sections.splice(insertIndex, 0, newSection);

    // Update the config
    await prisma.template.update({
      where: { id: template.id },
      data: { json_config: config },
    });

    // Also add default opening_hours to demo_data if not present
    const demo = (template.demo_data as any) || {};
    if (!demo.opening_hours) {
      demo.opening_hours = {
        monday: '09:00 - 18:00',
        tuesday: '09:00 - 18:00',
        wednesday: '09:00 - 18:00',
        thursday: '09:00 - 18:00',
        friday: '09:00 - 18:00',
        saturday: '10:00 - 16:00',
        sunday: 'Closed',
      };
      await prisma.template.update({
        where: { id: template.id },
        data: { demo_data: demo },
      });
    }
    console.log(`✅ Added OpeningHours to template ${template.id}`);
  }
}

addOpeningHoursToAllTemplates();