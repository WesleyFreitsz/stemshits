import styles from './footer.module.css';

const REPOSITORY = 'https://github.com/WesleyFreitsz/stemshits';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div>
        <p className={styles.lead}>Projeto de portfólio, sem fins comerciais.</p>
        <p>
          Os pacotes tocam arranjos em MIDI de poucos segundos, interpretados pelo navegador, sem nenhuma gravação original.
          O pacote Multipista usa trechos curtos de gravações, só para demonstração. Músicas, gravações e marcas pertencem
          aos seus donos, e este site não tem vínculo com eles. Se uma obra é sua e você quer que ela saia do jogo, peça a
          remoção.
        </p>
      </div>
      <p className={styles.links}>
        <a className="enamel dark" href={`${REPOSITORY}/issues/new?title=Pedido%20de%20remoção`} target="_blank" rel="noreferrer">
          Pedir remoção
        </a>
        <a className="enamel dark" href={REPOSITORY} target="_blank" rel="noreferrer">
          Ver o código
        </a>
      </p>
    </footer>
  );
}
