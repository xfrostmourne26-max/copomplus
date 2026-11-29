document.addEventListener('DOMContentLoaded', () => {

    //#region VARIAVEIS
    const textEditor = document.getElementById('resultado');
    const btnOutlines = document.getElementById('btnOutlines');
    let sortables = [];
    let mainSortable = null;
    let isOutlineOn = false;
    let isSortDragOn = false;
    //#endregion

    // Evita que contenteditable nativo roube o arraste do SortableJS
    if (textEditor && textEditor.getAttribute('contenteditable') === 'true') {
        textEditor.setAttribute('contenteditable', 'false');
    }

    //#region HELPERS DE ESTADO
    const isModoEdicaoAtivo = () => {
        const estadoEditando = (typeof EstadoFluxo !== 'undefined' && window.estadoAtual === EstadoFluxo.EDITANDO);
        return Boolean(estadoEditando || (textEditor && textEditor.classList.contains('modo-edicao-ativo')));
    };

    const isModoComplementandoAtivo = () => {
        return Boolean(typeof EstadoFluxo !== 'undefined' && window.estadoAtual === EstadoFluxo.COMPLEMENTANDO);
    };

    // Permite arrastar apenas em EDIÇÃO ou COMPLEMENTANDO
    const podeArrastarNoEstadoAtual = () => {
        return isModoEdicaoAtivo() || isModoComplementandoAtivo();
    };

    const deveBloquearBloco = (idCard) => {
        if (!podeArrastarNoEstadoAtual()) {
            return true;
        }

        // Em modo edição, nenhum bloco é bloqueado
        if (isModoEdicaoAtivo()) {
            return false;
        }

        // Em complementação, apenas o bloco sendo criado pode ser movido
        if (isModoComplementandoAtivo()) {
            return idCard !== 'bloco_complemento_output';
        }

        return true;
    };

    const aplicarEstadoSortableNosControles = () => {
        const permitido = podeArrastarNoEstadoAtual();
        isSortDragOn = permitido;

        if (mainSortable) mainSortable.option('disabled', !permitido);
        sortables.forEach(s => s.option('disabled', !permitido));
    };

    const sincronizarBloqueiosDeBlocos = () => {
        if (!textEditor) return;

        const blocks = textEditor.querySelectorAll('.text-piece');
        blocks.forEach(block => {
            const idCard = block.getAttribute('data-card-id');
            if (deveBloquearBloco(idCard)) {
                block.classList.add('locked-piece');
                block.setAttribute('draggable', 'false');
            } else {
                block.classList.remove('locked-piece');
                block.setAttribute('draggable', 'true');
            }
        });

        aplicarEstadoSortableNosControles();
    };
    //#endregion

    //#region INICIALIZADOR DO SORTABLEJS
    const calcularNovoPesoEntreVizinhos = (item) => {
        const siblings = Array.from(item.parentElement?.querySelectorAll('.text-piece') || [])
            .filter(el => el !== item);

        const allInLine = Array.from(item.parentElement?.querySelectorAll('.text-piece') || []);
        const idx = allInLine.indexOf(item);

        let prev = null;
        for (let i = idx - 1; i >= 0; i--) {
            if (allInLine[i].classList.contains('text-piece')) {
                prev = allInLine[i];
                break;
            }
        }

        let next = null;
        for (let i = idx + 1; i < allInLine.length; i++) {
            if (allInLine[i].classList.contains('text-piece')) {
                next = allInLine[i];
                break;
            }
        }

        let pesoPrev = prev ? parseFloat(prev.getAttribute('data-peso')) : null;
        let pesoNext = next ? parseFloat(next.getAttribute('data-peso')) : null;

        if (Number.isNaN(pesoPrev)) pesoPrev = null;
        if (Number.isNaN(pesoNext)) pesoNext = null;

        let novoPeso;
        if (pesoPrev !== null && pesoNext !== null) {
            novoPeso = (pesoPrev === pesoNext) ? pesoPrev + 0.1 : (pesoPrev + pesoNext) / 2;
        } else if (pesoPrev !== null) {
            novoPeso = pesoPrev + 1;
        } else if (pesoNext !== null) {
            novoPeso = pesoNext - 1;
        } else if (siblings.length === 0) {
            novoPeso = 0;
        } else {
            novoPeso = 0;
        }

        return Math.round(novoPeso * 10000) / 10000;
    };

    const onDragStart = (evt) => {
        if (!podeArrastarNoEstadoAtual()) {
            return false;
        }

        const item = evt.item;
        if (!item || item.classList.contains('locked-piece') || deveBloquearBloco(item.getAttribute('data-card-id'))) {
            return false;
        }

        if (window.getSelection) {
            window.getSelection().removeAllRanges();
        }
        item.classList.add('sortable-dragging');
        document.body.classList.add('is-dragging-piece');
    };

    const onDragEnd = (evt) => {
        document.body.classList.remove('is-dragging-piece');
        const item = evt.item;
        if (!item) return;

        item.classList.remove('sortable-dragging');

        const linhaDestino = item.closest('.text-line');
        if (linhaDestino) {
            const ctxDestino = parseInt(linhaDestino.getAttribute('data-contexto') || '0', 10);
            item.setAttribute('data-ordem-contexto', Number.isNaN(ctxDestino) ? 0 : ctxDestino);
        }

        const novoPeso = calcularNovoPesoEntreVizinhos(item);
        item.setAttribute('data-peso', novoPeso);
        item.dataset.manualOrder = 'true';

        if (item.getAttribute('data-card-id') === 'bloco_complemento_output') {
            const ctxAtual = parseInt(item.getAttribute('data-ordem-contexto') || '0', 10);
            window.posicaoSugeridaProximaOpcao = {
                contexto: Number.isNaN(ctxAtual) ? 0 : ctxAtual,
                peso: novoPeso
            };
        }

        atualizarBlocoTextoUI();
    };

    const initMainSortable = () => {
        if (!textEditor) return;
        if (mainSortable) mainSortable.destroy();

        const permitido = podeArrastarNoEstadoAtual();

        mainSortable = new Sortable(textEditor, {
            group: 'context-lines',
            draggable: '.text-line',
            animation: 150,
            filter: '.locked-piece, .bloco-cabecalho-resultado, .bloco-rodape-resultado',
            preventOnFilter: true,
            disabled: !permitido,
            onStart: onDragStart,
            onEnd: onDragEnd
        });
    };

    const initLineSortable = (lineElement) => {
        const permitido = podeArrastarNoEstadoAtual();

        const s = new Sortable(lineElement, {
            group: {
                name: 'shared-pieces',
                pull: true,
                put: true
            },
            draggable: '.text-piece:not(.locked-piece)',
            filter: '.locked-piece',
            preventOnFilter: true,
            forceFallback: false,
            animation: 150,
            disabled: !permitido,
            onStart: onDragStart,
            onEnd: onDragEnd
        });
        sortables.push(s);
    };

    // Cabeçalho e rodapé permanecem fixos e fora do drag&drop
    const criarLinhasDeContexto = () => {
        if (!textEditor) return;
        textEditor.innerHTML = '';
        sortables.forEach(s => s.destroy());
        sortables = [];

        // 1. Cabeçalho
        const header = document.createElement('div');
        header.id = 'despacho-header';
        header.className = 'bloco-cabecalho-resultado';
        textEditor.appendChild(header);

        // 2. Linhas do Sortable
        for (let i = 0; i <= 2; i++) {
            const line = document.createElement('div');
            line.className = 'text-line';
            line.setAttribute('data-contexto', i);
            textEditor.appendChild(line);
            initLineSortable(line);
        }

        // 3. Rodapé
        const footer = document.createElement('div');
        footer.id = 'despacho-footer';
        footer.className = 'bloco-rodape-resultado';
        textEditor.appendChild(footer);

        initMainSortable();
        sincronizarBloqueiosDeBlocos();

        if (typeof window.atualizarDisplayGlobais === 'function') {
            window.atualizarDisplayGlobais();
        }
    };

    const criarElementoTexto = (idCard, texto, contexto, ordemPeso) => {
        const piece = document.createElement('div');
        piece.className = 'text-piece';
        piece.setAttribute('data-card-id', idCard);
        piece.setAttribute('data-peso', ordemPeso);
        piece.setAttribute('data-ordem-contexto', contexto);

        if (deveBloquearBloco(idCard)) {
            piece.classList.add('locked-piece');
            piece.setAttribute('draggable', 'false');
        } else {
            piece.setAttribute('draggable', 'true');
        }

        piece.innerHTML = `
            <span class="idx-badge">0</span>
            <span class="content">${texto}</span><span class="suffix"></span>
        `;
        return piece;
    };
    //#endregion

    //#region MODO EDIÇÃO E COMPLEMENTAÇÃO
    window.ativarModoEdicao = () => {
        if (!textEditor) return;
        textEditor.classList.add('modo-edicao-ativo');
        sincronizarBloqueiosDeBlocos();
        atualizarBlocoTextoUI();
        if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
    };

    window.desativarModoEdicao = () => {
        if (!textEditor) return;
        textEditor.classList.remove('modo-edicao-ativo');
        sincronizarBloqueiosDeBlocos();
        atualizarBlocoTextoUI();
        if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
    };

    window.sincronizarEstadoEdicao = () => {
        if (isModoEdicaoAtivo()) {
            textEditor?.classList.add('modo-edicao-ativo');
        } else {
            textEditor?.classList.remove('modo-edicao-ativo');
        }
        sincronizarBloqueiosDeBlocos();
    };
    //#endregion

    //#region FUNÇÕES DE CRUD E UI
    window.addBlocoTexto = (idCard, texto, contexto = 0, ordemExibicao = null) => {
        if (!textEditor) return;
        const linhaAlvo = textEditor.querySelector(`.text-line[data-contexto="${contexto}"]`);
        if (!linhaAlvo) return;

        let blocoExistente = textEditor.querySelector(`.text-piece[data-card-id="${idCard}"]`);

        const posicionarBloco = (bloco, linha, pesoAlvo) => {
            bloco.setAttribute('data-peso', pesoAlvo);
            bloco.setAttribute('data-ordem-contexto', linha.getAttribute('data-contexto'));

            const irmaos = Array.from(linha.querySelectorAll('.text-piece')).filter(b => b !== bloco);

            let inseriu = false;
            for (let i = 0; i < irmaos.length; i++) {
                const pesoIrmao = parseFloat(irmaos[i].getAttribute('data-peso') || 9999);
                if (pesoIrmao > pesoAlvo) {
                    linha.insertBefore(bloco, irmaos[i]);
                    inseriu = true;
                    break;
                }
            }

            if (!inseriu) {
                linha.appendChild(bloco);
            }
        };

        if (blocoExistente) {
            const contentEl = blocoExistente.querySelector('.content');
            if (contentEl) contentEl.innerText = texto;

            const linhaAtual = blocoExistente.closest('.text-line');
            const pesoAtual = parseFloat(blocoExistente.getAttribute('data-peso') || 9999);

            const temPesoExplicito = (ordemExibicao !== null && ordemExibicao !== undefined && !Number.isNaN(parseFloat(ordemExibicao)));
            const pesoParaUsar = temPesoExplicito ? parseFloat(ordemExibicao) : pesoAtual;

            if (linhaAtual !== linhaAlvo) {
                posicionarBloco(blocoExistente, linhaAlvo, pesoParaUsar);
            } else if (temPesoExplicito && !blocoExistente.dataset.manualOrder && pesoParaUsar !== pesoAtual) {
                posicionarBloco(blocoExistente, linhaAlvo, pesoParaUsar);
            } else {
                blocoExistente.setAttribute('data-peso', pesoAtual);
            }
        } else {
            let pesoNovo;
            if (ordemExibicao !== null && ordemExibicao !== undefined && !Number.isNaN(parseFloat(ordemExibicao))) {
                pesoNovo = parseFloat(ordemExibicao);
            } else if (typeof EstadoFluxo !== 'undefined' && window.estadoAtual === EstadoFluxo.CATEGORIZANDO) {
                pesoNovo = 0;
            } else {
                pesoNovo = 9999;
            }

            const novoBloco = criarElementoTexto(idCard, texto, contexto, pesoNovo);
            posicionarBloco(novoBloco, linhaAlvo, pesoNovo);
        }

        sincronizarBloqueiosDeBlocos();
        atualizarBlocoTextoUI();
    };

    window.removerBlocoTexto = (idCard) => {
        if (!textEditor) return;
        const bloco = textEditor.querySelector(`.text-piece[data-card-id="${idCard}"]`);
        if (bloco) {
            bloco.remove();
            atualizarBlocoTextoUI();
        }
    };

    window.limparTodosBlocoTexto = () => {
        criarLinhasDeContexto();
    };

    const atualizarBlocoTextoUI = () => {
        if (!textEditor) return;
        const lines = textEditor.querySelectorAll('.text-line');
        let globalIndex = 0;

        lines.forEach(line => {
            const contextoId = line.getAttribute('data-contexto');
            const pieces = line.querySelectorAll('.text-piece');

            pieces.forEach((piece, idxFisicoNaTela) => {
                piece.setAttribute('data-ordem-contexto', contextoId);
                piece.setAttribute('data-ordem-exibicao', idxFisicoNaTela);
                piece.setAttribute('data-index', globalIndex);

                const pesoAtual = piece.getAttribute('data-peso') || "0";
                const badge = piece.querySelector('.idx-badge');

                if (badge) badge.innerText = `${globalIndex} | ${pesoAtual}`;

                const suffix = piece.querySelector('.suffix');
                const sufixoSelecionado = ".";
                if (suffix) suffix.innerText = (idxFisicoNaTela === pieces.length - 1) ? sufixoSelecionado : ' ';

                globalIndex++;
            });
        });

        if (typeof window.atualizarDisplayGlobais === 'function') {
            window.atualizarDisplayGlobais();
        }
    };

    window.obterDadosDeCadaBlocoTexto = () => {
        const posicoes = [];
        const lines = document.querySelectorAll('#resultado .text-line');

        lines.forEach(line => {
            const contexto = parseInt(line.getAttribute('data-contexto'), 10);
            line.querySelectorAll('.text-piece').forEach((piece) => {
                posicoes.push({
                    idCard: piece.getAttribute('data-card-id'),
                    data_contexto: contexto,
                    data_peso: parseFloat(piece.getAttribute('data-peso') || 0)
                });
            });
        });
        return posicoes;
    };
    //#endregion

    //#region Drag, Drop & Outlines (Visuais)
    window.ativarSortDrag = () => {
        sincronizarBloqueiosDeBlocos();
        if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
    };

    window.desativarSortDrag = () => {
        // Se ainda estiver em COMPLEMENTANDO ou EDITANDO, mantém permitido
        if (podeArrastarNoEstadoAtual()) {
            sincronizarBloqueiosDeBlocos();
            if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
            return;
        }

        isSortDragOn = false;
        if (mainSortable) mainSortable.option('disabled', true);
        sortables.forEach(s => s.option('disabled', true));
        sincronizarBloqueiosDeBlocos();
        if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
    };

    if (btnOutlines) {
        btnOutlines.addEventListener('click', () => {
            isOutlineOn = !isOutlineOn;
            textEditor.classList.toggle('show-outlines', isOutlineOn);
            btnOutlines.classList.toggle('ativo', isOutlineOn);
            if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
        });
    }

    window.ativarOutlines = () => {
        isOutlineOn = true;
        textEditor.classList.add('show-outlines');
        if (btnOutlines) btnOutlines.classList.add('ativo');
        if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
    };

    window.desativarOutlines = () => {
        isOutlineOn = false;
        textEditor.classList.remove('show-outlines');
        if (btnOutlines) btnOutlines.classList.remove('ativo');
        if (typeof window.atualizarDisplayGlobais === 'function') window.atualizarDisplayGlobais();
    };
    //#endregion

    criarLinhasDeContexto();
});