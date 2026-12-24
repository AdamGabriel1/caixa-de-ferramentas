// No GitHub Actions, GITHUB_REPOSITORY é "usuario/repositorio".
const repository = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'caixa-de-ferramentas';

/** Caminho do site: /<repositorio>/, ou / em um repositório usuario.github.io. */
export const base = repository.endsWith('.github.io') ? '/' : `/${repository}/`;
