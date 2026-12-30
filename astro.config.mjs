import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: 'https://siphai-soc.github.io',
  base: '/docs',
  integrations: [
    starlight({
      title: 'SipHAI SOC Docs',
      description: 'Documentation of SiphAI',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/SiphAI-SOC' },
      ],
      sidebar: [
        {
          label: 'Overview',
          items: [
            { label: 'Introduction', slug: 'index' },
            { label: 'Architecture', slug: 'architecture' },
            { label: 'Homebrew Installation', slug: 'homebrew' },
          ],
        },
        {
          label: 'Core',
          items: [{ autogenerate: { directory: 'core' } }],
        },
        {
          label: 'MCP',
          items: [{ autogenerate: { directory: 'mcp' } }],
        },
        {
          label: 'Design',
          items: [{ autogenerate: { directory: 'design' } }],
        },
      ],
    }),
  ],
});
