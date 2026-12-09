import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://siphai-soc.github.io',
  base: '/docs',
  integrations: [
    starlight({
      title: 'SipHAI SOC Docs',
      description: 'Documentation for siphai-core and siphai-mcp',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/SiphAI-SOC' },
      ],
      sidebar: [
        {
          label: 'Overview',
          items: [
            { label: 'Introduction', slug: 'index' },
            { label: 'Architecture', slug: 'architecture' },
          ],
        },
        {
          label: 'siphai-core',
          items: [{ autogenerate: { directory: 'core' } }],
        },
        {
          label: 'siphai-mcp',
          items: [{ autogenerate: { directory: 'mcp' } }],
        },
        {
          label: 'Design',
          items: [{ autogenerate: { directory: 'design' } }],
        },
        {
          label: 'Training',
          items: [{ autogenerate: { directory: 'training' } }],
        },
      ],
    }),
  ],
});
