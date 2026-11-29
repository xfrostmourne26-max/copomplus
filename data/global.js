document.addEventListener('DOMContentLoaded', () => {
    const btnToggleDados = document.getElementById('btnToggleDados');
    const containerDados = document.getElementById('containerDados');

    const camposIds = ['nome', 'contato', 'cidade', 'bairro', 'endereco', 'numero', 'complemento'];
    const inputs = {};
    camposIds.forEach(id => {
        inputs[id] = document.getElementById(id);
    });

    const selectSolicita = document.getElementById('solicita');
    const resultadoDiv = document.getElementById('resultado');

    function limparCamposGlobais() {
        camposIds.forEach(id => {
            if (inputs[id]) inputs[id].value = '';
        });
        atualizarCabecalhoDespacho();
    }

    if (btnToggleDados && containerDados) {
        containerDados.classList.add('oculto');
        btnToggleDados.textContent = '▶ Mostrar Identificação e Localização';

        btnToggleDados.addEventListener('click', () => {
            const estaOculto = containerDados.classList.toggle('oculto');
            btnToggleDados.textContent = estaOculto
                ? '▶ Mostrar Identificação e Localização'
                : '▼ Ocultar Identificação e Localização';

            if (estaOculto) {
                limparCamposGlobais();
            }
        });
    }

    function atualizarCabecalhoDespacho() {
        if (!resultadoDiv) return;

        const nome = inputs.nome?.value.trim() || '';
        const contato = inputs.contato?.value.trim() || '';
        const cidade = inputs.cidade?.value.trim() || '';
        const bairro = inputs.bairro?.value.trim() || '';
        const endereco = inputs.endereco?.value.trim() || '';
        const numero = inputs.numero?.value.trim() || '';
        const complemento = inputs.complemento?.value.trim() || '';

        let blocoCabecalho =
            resultadoDiv.querySelector('#despacho-header') ||
            resultadoDiv.querySelector('.bloco-cabecalho-resultado');

        const linhas = [];

        if (nome || contato) {
            const linhaId = [];
            if (nome) linhaId.push(`<strong>NOME:</strong> ${nome.toUpperCase()}`);
            if (contato) linhaId.push(`<strong>CONTATO:</strong> ${contato}`);
            linhas.push(linhaId.join(' | '));
        }

        const partesEndereco = [];
        if (endereco) partesEndereco.push(endereco.toUpperCase());
        if (numero) partesEndereco.push(`Nº ${numero.toUpperCase()}`);
        if (complemento) partesEndereco.push(`(${complemento.toUpperCase()})`);
        if (bairro) partesEndereco.push(`- BAIRRO: ${bairro.toUpperCase()}`);
        if (cidade) partesEndereco.push(`- ${cidade.toUpperCase()}`);

        if (partesEndereco.length > 0) {
            linhas.push(`<strong>LOCALIZAÇÃO:</strong> ${partesEndereco.join(' ')}`);
        }

        if (linhas.length === 0) {
            if (blocoCabecalho) blocoCabecalho.innerHTML = '';
            return;
        }

        if (!blocoCabecalho) {
            blocoCabecalho = document.createElement('div');
            blocoCabecalho.id = 'despacho-header';
            blocoCabecalho.className = 'bloco-cabecalho-resultado';
            resultadoDiv.prepend(blocoCabecalho);
        }

        blocoCabecalho.innerHTML = linhas.join('<br>');
    }

    function atualizarSolicitacaoDespacho() {
        if (!resultadoDiv) return;

        const rawSolicitacao = selectSolicita?.value?.trim() || '';
        const textoOpcaoSelecionada =
            selectSolicita && selectSolicita.selectedIndex > 0
                ? selectSolicita.options[selectSolicita.selectedIndex]?.text?.trim() || ''
                : '';

        const solicitacao =
            rawSolicitacao && !rawSolicitacao.startsWith('--')
                ? rawSolicitacao
                : textoOpcaoSelecionada && !textoOpcaoSelecionada.startsWith('--')
                ? textoOpcaoSelecionada
                : '';

        let blocoSolicitacao = resultadoDiv.querySelector('.bloco-solicitacao-resultado');

        if (!solicitacao) {
            if (blocoSolicitacao) blocoSolicitacao.remove();
            return;
        }

        if (!blocoSolicitacao) {
            blocoSolicitacao = document.createElement('div');
            blocoSolicitacao.className = 'bloco-solicitacao-resultado';

            const footer = resultadoDiv.querySelector('#despacho-footer');
            if (footer) {
                footer.appendChild(blocoSolicitacao);
            } else {
                resultadoDiv.appendChild(blocoSolicitacao);
            }
        }

        blocoSolicitacao.textContent = solicitacao;
    }

    camposIds.forEach(id => {
        if (inputs[id]) {
            inputs[id].addEventListener('input', atualizarCabecalhoDespacho);
        }
    });

    if (selectSolicita) {
        selectSolicita.addEventListener('change', () => {
            atualizarSolicitacaoDespacho();
            window.gerarDespacho?.();
        });
    }

    window.atualizarDisplayGlobais = function () {
        atualizarCabecalhoDespacho();
        atualizarSolicitacaoDespacho();
    };

    window.atualizarCabecalhoDespacho = atualizarCabecalhoDespacho;
    window.limparCamposGlobais = limparCamposGlobais;

    if (typeof window.registrarDespachoEventos === 'function') {
        window.registrarDespachoEventos();
    }

    window.atualizarSufixosVisuais = function () {
        if (!resultadoDiv) return;

        const lines = resultadoDiv.querySelectorAll('.text-line');
        lines.forEach(line => {
            const pieces = line.querySelectorAll('.text-piece');
            pieces.forEach((piece, idx) => {
                const suffix = piece.querySelector('.suffix');
                if (!suffix) return;

                // Mantém ponto final no último bloco da linha e espaço entre blocos
                suffix.textContent = (idx === pieces.length - 1) ? '.' : ' ';
            });
        });
    };
});