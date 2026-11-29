import * as db from './database.js';

//#region EVENTOS
window.registrarEditorEventos = function() {
    const btnModoEdicaoElement = document.getElementById("btnModoEdicao");
    const btnSalvarEdicaoElement = document.getElementById("btnSalvarEdicao");
    const btnCancelarEdicaoElement = document.getElementById("btnCancelarEdicao");

    if (btnModoEdicaoElement && !btnModoEdicaoElement.dataset.boundEditMode) {
        btnModoEdicaoElement.dataset.boundEditMode = "true";
        btnModoEdicaoElement.addEventListener("click", async () => {
            if (window.estadoAtual !== EstadoFluxo.EDITANDO) {
                await window.iniciarModoEdicao();
            }
        });
    }

    if (btnSalvarEdicaoElement && !btnSalvarEdicaoElement.dataset.boundSaveEdit) {
        btnSalvarEdicaoElement.dataset.boundSaveEdit = "true";
        btnSalvarEdicaoElement.addEventListener("click", async () => {
            if (window.estadoAtual === EstadoFluxo.EDITANDO) {
                const resultado = await window.salvarCardsModificados();

                await window.finalizarModoEdicaoComSucesso();

                if (resultado === 'salvo') {
                    window.mostrarToast("Organização salva com sucesso!");
                } else if (resultado === 'nada') {
                    window.mostrarToast("Nenhuma alteração feita. Edição finalizada.");
                } else {
                    window.mostrarToast("Erro ao salvar posições.");
                }
            }
        });
    }

    if (btnCancelarEdicaoElement && !btnCancelarEdicaoElement.dataset.boundCancelEdit) {
        btnCancelarEdicaoElement.dataset.boundCancelEdit = "true";
        btnCancelarEdicaoElement.addEventListener("click", async () => {
            if (window.estadoAtual === EstadoFluxo.EDITANDO) {
                await window.cancelarModoEdicao();
            }
        });
    }
};
//#endregion

const EditState = Object.freeze({
    DEFAULT: "EditingDefault",
    CATEG: "EditingCateg",
    CARD: "EditingCard"
});
let currentEditState = EditState.DEFAULT;

window.itemSendoEditado = null;

function obterIdCategoriaAtiva() {
    const inputCateg = document.getElementById("categoria");
    const raw = window.categoriaSelecionada?.id ?? inputCateg?.dataset?.selectedId ?? null;
    const num = Number(raw);
    return Number.isInteger(num) && num > 0 ? num : null;
}

//#region FUNÇÕES AUXILIARES PRIVADAS
// =====================================================

const configurarGridStack = (ativar) => {
    if (!window.grid) return;

    if (ativar) {
        window.grid.enable();
        setTimeout(() => {
            document.querySelectorAll('.grid-stack-item').forEach(card => {
                card.removeAttribute('gs-locked');
                card.removeAttribute('gs-no-move');
                card.removeAttribute('gs-no-resize');
                card.style.pointerEvents = 'auto';
                window.grid.update(card, { locked: false, noMove: false, noResize: false });
                window.grid.movable(card, true);
                window.grid.resizable(card, true);
            });
        }, 50);
    } else {
        document.querySelectorAll('.grid-stack-item').forEach(card => {
            card.setAttribute('gs-locked', 'true');
            card.setAttribute('gs-no-move', 'true');
            card.setAttribute('gs-no-resize', 'true');
            window.grid.update(card, { locked: true, noMove: true, noResize: true });
        });
        window.grid.disable();
    }
};

const showBtnCateg = (ativar) => {
    if (ativar) {
        const linhaCategoria = document.querySelector('.linha-categoria');

        if (linhaCategoria) {
            linhaCategoria.style.position = 'relative';

            // --- BOTÃO EDITAR CATEGORIA (Canto Superior Esquerdo) ---
            if (!document.getElementById('btnEditarCategDinamico')) {
                const btnEditCateg = document.createElement('button');
                btnEditCateg.id = 'btnEditarCategDinamico';
                btnEditCateg.className = 'btn-acao-card btn-editar';
                btnEditCateg.textContent = '</>';
                btnEditCateg.title = "Editar esta categoria";

                btnEditCateg.addEventListener('click', window.abrirEdicaoCategoria);
                linhaCategoria.appendChild(btnEditCateg);
            }

            // --- BOTÃO EXCLUIR CATEGORIA (Canto Superior Direito) ---
            if (!document.getElementById('btnExcluirCategDinamico')) {
                const btnDelCateg = document.createElement('button');
                btnDelCateg.id = 'btnExcluirCategDinamico';
                btnDelCateg.className = 'btn-acao-card btn-excluir';
                btnDelCateg.textContent = '<x>';
                btnDelCateg.title = "Excluir esta categoria permanentemente";

                btnDelCateg.addEventListener('click', window.abrirExclusaoCategoria);
                linhaCategoria.appendChild(btnDelCateg);
            }
        }
    } else {
        const btnEditCateg = document.getElementById('btnEditarCategDinamico');
        if (btnEditCateg) {
            btnEditCateg.removeEventListener('click', window.abrirEdicaoCategoria);
            btnEditCateg.remove();
        }

        const btnDelCateg = document.getElementById('btnExcluirCategDinamico');
        if (btnDelCateg) {
            btnDelCateg.removeEventListener('click', window.abrirExclusaoCategoria);
            btnDelCateg.remove();
        }
    }
};

const showBtnCards = (ativar) => {
    if (ativar) {
        document.querySelectorAll('.grid-stack-item-content').forEach(card => {
            card.style.cursor = "default";

            // --- BOTÃO EDITAR CARD (Canto Superior Esquerdo) ---
            let btnEdit = card.querySelector('.btn-editar');
            if (!btnEdit) {
                btnEdit = document.createElement('button');
                btnEdit.className = 'btn-acao-card btn-editar';
                btnEdit.textContent = '</>';
                btnEdit.title = "Editar este card";

                card.appendChild(btnEdit);
            }

            btnEdit.removeEventListener('click', window.abrirEdicaoCard);
            btnEdit.addEventListener('click', window.abrirEdicaoCard);

            // --- BOTÃO EXCLUIR CARD (Canto Superior Direito) ---
            let btnDel = card.querySelector('.btn-excluir');
            if (!btnDel) {
                btnDel = document.createElement('button');
                btnDel.className = 'btn-acao-card btn-excluir';
                btnDel.textContent = '<x>';
                btnDel.title = "Excluir este card";

                card.appendChild(btnDel);
            }
            btnDel.removeEventListener('click', window.abrirExclusaoCard);
            btnDel.addEventListener('click', window.abrirExclusaoCard);
        });
    } else {
        document.querySelectorAll('.btn-acao-card').forEach(btn => btn.remove());
    }
};

const alternarBotoesEdicao = (isEditando) => {
    window.fecharPainelUsuario?.();

    const btnGrid = document.getElementById("btnGrid");
    const btnOutlines = document.getElementById("btnOutlines");
    const camposDinamicos = document.getElementById("camposDinamicos");
    const resultadoEl = document.getElementById("resultado");

    window.PainelEdicao(isEditando);

    const temPermissao = !window.nivelPermissaoUsuario || window.nivelPermissaoUsuario >= 3;
    const mostrarBotoesAdicionais = !isEditando && temPermissao;

    ["btnComplemento", "btnNovaCategoria"].forEach(id => window.alterarVisibilidadeElemento(id, mostrarBotoesAdicionais));

    if (btnGrid) btnGrid.style.display = isEditando ? "inline-block" : "none";
    if (btnOutlines) btnOutlines.style.display = isEditando ? "inline-block" : "none";

    document.body.classList.toggle("mostrar-grid", isEditando);
    document.body.classList.toggle("mostrar-outlines", isEditando);

    if (resultadoEl) {
        resultadoEl.classList.toggle("modo-edicao-ativo", isEditando);
    }

    if (camposDinamicos) {
        camposDinamicos.classList.toggle("modo-edicao", isEditando);
        camposDinamicos.classList.toggle('mostrar-borda', isEditando);
    }
};

//#endregion

//#region EDIÇÃO
// =====================================================

window.iniciarModoEdicao = async function() {
    if (!window.temCategoria?.()) {
        window.mostrarToast("Selecione uma Categoria para Editar.");
        return;
    }

    if (window.estadoAtual === EstadoFluxo.CATEGORIZANDO) window.fecharNovaCategoria?.();
    if (window.estadoAtual === EstadoFluxo.COMPLEMENTANDO) window.fecharNovoComplemento?.();

    window.estadoAtual = EstadoFluxo.EDITANDO;
    currentEditState = EditState.DEFAULT;

    alternarBotoesEdicao(true);
    window.bloquearCateg?.(true);
    window.ativarOutlines?.();
    window.ativarModoEdicao?.();
    window.ativarGrid?.();

    configurarGridStack(true);

    if (window.sortableContexto) window.sortableContexto.option("disabled", false);
    if (window.sortableExibicao) window.sortableExibicao.option("disabled", false);

    window.atualizarFormulario?.();
    window.sincronizarEstadoEdicao?.();

    showBtnCateg(true);
    showBtnCards(true);
    window.desabilitarBotoesAcoes?.();
    window.mostrarToast("Modo Edição ativado: Mova/redimensione todos os cards e blocos de texto.");
};

window.reaplicarEventosModoEdicao = function() {
    if (window.estadoAtual !== EstadoFluxo.EDITANDO) return;

    alternarBotoesEdicao(true);
    window.ativarModoEdicao?.();
    configurarGridStack(true);
    showBtnCards(true);
};

window.limparInterfaceModoEdicao = async function() {
    window.estadoAtual = EstadoFluxo.FORMULANDO;
    alternarBotoesEdicao(false);
    window.desativarOutlines?.();
    window.desativarModoEdicao?.();
    window.desativarGrid?.();
    configurarGridStack(false);
    if (window.sortableContexto) window.sortableContexto.option("disabled", true);
    if (window.sortableExibicao) window.sortableExibicao.option("disabled", true);

    currentEditState = EditState.DEFAULT;
    showBtnCateg(false);
    showBtnCards(false);
    window.bloquearCateg?.(false);
    window.habilitarBotoesAcoes?.();
};

window.finalizarModoEdicaoComSucesso = async function() {
    const idCateg = obterIdCategoriaAtiva();
    await window.limparInterfaceModoEdicao();
    if (idCateg) {
        await db.carregarDadosDaCategoria(idCateg);
        window.atualizarFormulario?.();
    }
};

window.cancelarModoEdicao = async function() {
    if (!confirm("Tem certeza que deseja CANCELAR as edições?\nTodas as alterações de layout não salvas serão perdidas (Cards excluídos não serão restaurados).")) {
        return;
    }

    const idCateg = obterIdCategoriaAtiva();
    window.mostrarToast("Cancelando edição e restaurando layout original...");
    await window.limparInterfaceModoEdicao();
    if (idCateg) {
        await db.carregarDadosDaCategoria(idCateg);
        window.atualizarFormulario?.();
    }
    window.mostrarToast("Edição cancelada!");
};

window.salvarCardsModificados = async function() {
    const atualizacoes = { campos_formulario: {}, lista_formulario: {}, lista_opcao: {} };
    const posicoesTextos = window.obterDadosDeCadaBlocoTexto?.() || [];

    if (window.grid) {
        window.grid.engine.nodes.forEach(node => {
            if (!node.el) return;
            const contentDiv = node.el.querySelector('.grid-stack-item-content');
            if (!contentDiv) return;

            const idCard = parseInt(contentDiv.getAttribute('data-id'), 10);
            if (isNaN(idCard)) return;

            const tabela = contentDiv.getAttribute('data-tabela') || 'campos_formulario';
            if (!atualizacoes[tabela]) atualizacoes[tabela] = {};

            atualizacoes[tabela][idCard] = {
                id: idCard,
                grid_x: node.x,
                grid_y: node.y,
                grid_w: node.w,
                grid_h: node.h
            };
        });
    }

    // Guarda nova ordem dos blocosTextos
    posicoesTextos.forEach(pos => {
        const idStr = String(pos.idCard || "");
        if (!idStr || idStr.startsWith("bloco_")) return;

        const isOpcao = idStr.startsWith('opcao_');
        const idInt = parseInt(idStr.replace(/\D/g, ''), 10);
        if (isNaN(idInt)) return;

        const tabela = isOpcao ? 'lista_opcao' : 'campos_formulario';
        if (!atualizacoes[tabela][idInt]) atualizacoes[tabela][idInt] = { id: idInt };

        atualizacoes[tabela][idInt].data_contexto = parseInt(pos.data_contexto, 10);
        atualizacoes[tabela][idInt].data_peso = parseFloat(pos.data_peso);
    });

    try {
        let algoParaSalvar = false;

        for (const [tabela, records] of Object.entries(atualizacoes)) {
            const arr = Object.values(records);
            if (arr.length > 0) {
                algoParaSalvar = true;
                await db.atualizarCardsEmLote(tabela, arr);
            }
        }

        return algoParaSalvar ? 'salvo' : 'nada';
    } catch (error) {
        console.error("Erro ao salvar atualizações unificadas em lote:", error);
        return 'erro';
    }
};

//#region EDIÇÃO DE DADOS EXISTENTES
window.sincronizarTelaEditor = function() {
    if (window.estadoAtual === EstadoFluxo.EDITANDO) {
        window.ativarModoEdicao?.();
        configurarGridStack(true);
        showBtnCards(true);
    } else if (typeof window.sincronizarEstadoEdicao === "function") {
        window.sincronizarEstadoEdicao();
    }
};

window.abrirEdicaoCategoria = async function() {
    resetarPainel();
    const idCateg = obterIdCategoriaAtiva();

    if (!idCateg) {
        window.mostrarToast("Nenhuma categoria selecionada para edição.");
        console.error("ID da categoria não definido.");
        return;
    }

    currentEditState = EditState.CATEG;

    window.itemSendoEditado = {
        id: idCateg,
        tabelaOrigem: 'categorias'
    };

    window.PainelRegistro(true);
    window.PainelEdicao(false, true);
    window.alternarColuneDireita(false);

    ["btnRegistrar", "btnCancelar", "novaCategCampos", "categoriaNome", "categResultado", "naturezasCampo"].forEach(id => {
        window.alterarVisibilidadeElemento(id, true);
    });

    const dadosCateg = await db.coletarDadosDoBanco(idCateg, 'categorias');
    if (dadosCateg) {
        const inputNome = document.getElementById("categoriaNome");
        const inputTexto = document.getElementById("inputCategResultado");

        if (inputNome) inputNome.value = dadosCateg.nome || "";
        if (inputTexto) inputTexto.value = dadosCateg.texto_output || "";

        preencherInputNatureza(dadosCateg.natureza_id);
    }
};

window.abrirEdicaoCard = async function(evento) {
    resetarPainel();
    const contentDiv = evento.currentTarget.closest('.grid-stack-item-content');
    if (!contentDiv) return;

    const idCard = contentDiv.getAttribute('data-id');
    const tabela = contentDiv.getAttribute('data-tabela') || 'campos_formulario';
    if (!idCard) return;

    currentEditState = EditState.CARD;

    window.itemSendoEditado = {
        id: idCard,
        tabelaOrigem: tabela
    };

    window.PainelRegistro(true);
    window.PainelEdicao(false, true);

    if (tabela === 'lista_formulario') {
        window.alternarColuneDireita(true);
        const selectElement = contentDiv.querySelector('select');
        const valorSelecionado = selectElement?.value;
        const dropdownPai = window.listasDaCategoria?.find(l => String(l.id) === String(idCard));

        if (!valorSelecionado || valorSelecionado.trim() === "") {
            ["btnRegistrar", "btnCancelar", "novoCardCampos", "listaNome", "regraOculto"].forEach(id => {
                window.alterarVisibilidadeElemento(id, true);
            });
            const dadosLista = await db.coletarDadosDoBanco(idCard, 'lista_formulario');

            if (dadosLista) {
                const inputListaNome = document.getElementById("inputListaNome");
                if (inputListaNome) inputListaNome.value = dadosLista.valor_opcao || "";

                popularSelectOcultoAte(idCard, 'lista_formulario');
                const qtdSelecionados = preencherSelectMultiplo("selectRegraOculto", dadosLista.oculto_ate);

                window.alterarVisibilidadeElemento("regraOcultoOperadorContainer", qtdSelecionados > 1);

                const checkboxOperador = document.getElementById("checkboxRegraOcultoOperador");
                if (checkboxOperador) {
                    const ocultoStr = String(dadosLista.oculto_ate || "");
                    checkboxOperador.checked = !ocultoStr.includes("||");
                }
            }
        } else if (dropdownPai?.opcoes) {
            window.alternarColuneDireita(false);
            const dadosCard = dropdownPai.opcoes.find(op => String(op.id) === String(valorSelecionado) || op.nome_campo === valorSelecionado);

            if (dadosCard) {
                ["btnRegistrar", "btnCancelar", "novoCardCampos", "nomeOpcao", "textoResultado", "naturezasCampo", "aditivoCampo"].forEach(id => {
                    window.alterarVisibilidadeElemento(id, true);
                });
                window.itemSendoEditado.id = dadosCard.id;
                window.itemSendoEditado.tabelaOrigem = 'lista_opcao';

                const dadosOpcao = await db.coletarDadosDoBanco(dadosCard.id, 'lista_opcao');

                if (dadosOpcao) {
                    const inputNomeOpcao = document.getElementById("inputNomeOpcao");
                    const inputTextoResultado = document.getElementById("inputTextoResultado");
                    const inputAditivoTexto = document.getElementById("inputAditivoTexto");
                    const selectAditivoPosicao = document.getElementById("selectAditivoPosicao");

                    if (inputNomeOpcao) inputNomeOpcao.value = dadosOpcao.nome_campo || "";
                    if (inputTextoResultado) inputTextoResultado.value = dadosOpcao.texto_output || "";
                    if (inputAditivoTexto) inputAditivoTexto.value = dadosOpcao.aditivo_texto || "";
                    if (selectAditivoPosicao) selectAditivoPosicao.value = dadosOpcao.aditivo_posicao || "";
                    preencherInputNatureza(dadosOpcao.natureza_id);
                }
            }
        }
    } else {
        window.alternarColuneDireita(true);
        ["btnRegistrar", "btnCancelar", "novoCardCampos", "nomeOpcao", "textoResultado", "regraOculto", "naturezasCampo", "aditivoCampo"].forEach(id => {
            window.alterarVisibilidadeElemento(id, true);
        });

        const dadosCampo = await db.coletarDadosDoBanco(idCard, 'campos_formulario');

        if (dadosCampo) {
            const inputNomeOpcao = document.getElementById("inputNomeOpcao");
            const inputTextoResultado = document.getElementById("inputTextoResultado");
            const inputAditivoTexto = document.getElementById("inputAditivoTexto");
            const selectAditivoPosicao = document.getElementById("selectAditivoPosicao");

            if (inputNomeOpcao) inputNomeOpcao.value = dadosCampo.nome_campo || "";
            if (inputTextoResultado) inputTextoResultado.value = dadosCampo.texto_output || "";
            if (inputAditivoTexto) inputAditivoTexto.value = dadosCampo.aditivo_texto || "";
            if (selectAditivoPosicao) selectAditivoPosicao.value = dadosCampo.aditivo_posicao || "";
            preencherInputNatureza(dadosCampo.natureza_id);

            popularSelectOcultoAte(idCard, 'campos_formulario');
            const qtdSelecionados = preencherSelectMultiplo("selectRegraOculto", dadosCampo.oculto_ate);

            window.alterarVisibilidadeElemento("regraOcultoOperadorContainer", qtdSelecionados > 1);

            const checkboxOperador = document.getElementById("checkboxRegraOcultoOperador");
            if (checkboxOperador) {
                const ocultoStr = String(dadosCampo.oculto_ate || "");
                checkboxOperador.checked = !ocultoStr.includes("||");
            }
        }
    }
};

function resetarPainel() {
    [
        "btnRegistrar", "btnCancelar", "novaCategCampos", "categoriaNome", "categResultado",
        "novoCardCampos", "listaTipo", "listaNome", "nomeOpcao", "textoResultado",
        "regraOculto", "regraOcultoOperadorContainer", "naturezasCampo",
        "aditivoCampo"
    ].forEach(id => window.alterarVisibilidadeElemento(id, false));
}

window.fecharPainelEdicao = function() {
    window.PainelRegistro(false);
    window.PainelEdicao(true);
    window.alternarColuneDireita(false);

    [
        "btnRegistrar",
        "btnCancelar",
        "novaCategCampos",
        "categoriaNome",
        "categResultado",
        "novoCardCampos",
        "listaTipo",
        "listaNome",
        "nomeOpcao",
        "textoResultado",
        "regraOculto",
        "regraOcultoOperadorContainer",
        "naturezasCampo",
        "aditivoCampo"
    ].forEach(id => window.alterarVisibilidadeElemento(id, false));

    currentEditState = EditState.DEFAULT;
    window.itemSendoEditado = null;
};

window.salvarNovosDados = async function() {
    if (!window.nivelPermissaoUsuario || window.nivelPermissaoUsuario < 2) {
        window.mostrarToast("Ação não autorizada.");
        return;
    }

    if (!window.itemSendoEditado || !window.itemSendoEditado.id) {
        window.mostrarToast("Nenhum item em edição encontrado!");
        return;
    }

    const idItem = window.itemSendoEditado.id;
    const tipoTabela = window.itemSendoEditado.tabelaOrigem;
    const idCategAtiva = obterIdCategoriaAtiva();

    try {
        let sucesso = false;

        if (currentEditState === EditState.CATEG) {
            const inputNomeCateg = document.getElementById("categoriaNome")?.value.trim() || "";

            if (!inputNomeCateg) {
                window.mostrarToast("O nome da categoria não pode ficar vazio!");
                return;
            }

            const dados = window.entregarDadosParaEdicao(idItem, currentEditState, tipoTabela);
            sucesso = await db.atualizarCategoriaDB(idItem, dados);
        } else if (currentEditState === EditState.CARD) {
            let nomeEditado = "";
            if (tipoTabela === 'lista_formulario') {
                nomeEditado = document.getElementById("inputListaNome")?.value.trim() || "";
            } else {
                nomeEditado = document.getElementById("inputNomeOpcao")?.value.trim() || "";
            }

            if (!nomeEditado) {
                window.mostrarToast("O nome não pode ficar vazio!");
                return;
            }

            let nomeDuplicado = false;

            if (window.camposDaCategoria && window.camposDaCategoria.length > 0) {
                if (window.camposDaCategoria.some(c => c.nome_campo.toLowerCase() === nomeEditado.toLowerCase() && String(c.id) !== String(idItem))) {
                    nomeDuplicado = true;
                }
            }

            if (!nomeDuplicado && window.listasDaCategoria && window.listasDaCategoria.length > 0) {
                for (const lista of window.listasDaCategoria) {
                    if (lista.valor_opcao.toLowerCase() === nomeEditado.toLowerCase() && String(lista.id) !== String(idItem)) {
                        nomeDuplicado = true;
                        break;
                    }
                    if (lista.opcoes && lista.opcoes.length > 0) {
                        if (lista.opcoes.some(op => op.nome_campo.toLowerCase() === nomeEditado.toLowerCase() && String(op.id) !== String(idItem))) {
                            nomeDuplicado = true;
                            break;
                        }
                    }
                }
            }

            if (nomeDuplicado) {
                window.mostrarToast("Já existe um campo ou opção com este nome nesta categoria!");
                return;
            }

            const dados = window.entregarDadosParaEdicao(idItem, currentEditState, tipoTabela);

            if (tipoTabela === 'campos_formulario') {
                sucesso = await db.atualizarCampoNormalDB(idItem, dados);
            } else if (tipoTabela === 'lista_formulario') {
                sucesso = await db.atualizarListaDB(idItem, dados);
            } else if (tipoTabela === 'lista_opcao') {
                sucesso = await db.atualizarOpcaoListaDB(idItem, dados);
            }
        }

        if (sucesso) {
            window.mostrarToast("Edição salva com sucesso!");
            window.limparPagina?.(true);

            if (currentEditState === EditState.CATEG) {
                await db.carregarCategorias();
            } else if (idCategAtiva) {
                await db.carregarDadosDaCategoria(idCategAtiva);
            }

            window.fecharPainelEdicao();
            window.reaplicarEventosModoEdicao();
        }
    } catch (error) {
        console.error("Erro ao salvar edição:", error);
        window.mostrarToast("Erro ao salvar edição. Tente novamente.");
    }
};

//#region HELPER DO CARREGAMENTO DE DADOS PARA EDIÇÃO
function popularSelectOcultoAte(idExcluir = null, tipoExcluir = null) {
    const selectOculto = document.getElementById("selectRegraOculto");
    if (!selectOculto) return;

    const htmlPadrao = `<option value="">Nenhuma (Sempre Visível)</option>`;

    const camposFiltrados = (window.camposDaCategoria || [])
        .filter(c => !(tipoExcluir === 'campos_formulario' && String(c.id) === String(idExcluir)))
        .sort((a, b) => a.nome_campo.localeCompare(b.nome_campo, 'pt-BR'));

    const listasFiltradas = (window.listasDaCategoria || [])
        .filter(l => !(tipoExcluir === 'lista_formulario' && String(l.id) === String(idExcluir)))
        .sort((a, b) => a.valor_opcao.localeCompare(b.valor_opcao, 'pt-BR'));

    const camposGroup = camposFiltrados.length
        ? `<optgroup label="Campos Regulares">` +
          camposFiltrados.map(c => `<option value="campo_${c.id}">${c.nome_campo}</option>`).join("") +
          `</optgroup>`
        : "";

    const listasGroup = listasFiltradas.map(lista => {
        const opcoesOrdenadas = [...(lista.opcoes || [])].sort((a, b) => a.nome_campo.localeCompare(b.nome_campo, 'pt-BR'));
        const subOpcoes = opcoesOrdenadas.map(o => `<option value="opcao_${o.id}">↳ Somente se: ${o.nome_campo}</option>`).join("");
        return `
            <optgroup label="Lista: ${lista.valor_opcao}">
                <option value="lista_${lista.id}">Qualquer opção de: ${lista.valor_opcao}</option>
                ${subOpcoes}
            </optgroup>
        `;
    }).join("");

    selectOculto.innerHTML = htmlPadrao + camposGroup + listasGroup;
}

function preencherSelectMultiplo(idSelect, valoresDoBanco) {
    const select = document.getElementById(idSelect);
    if (!select) return 0;

    let valoresArray = [];
    if (valoresDoBanco) {
        if (Array.isArray(valoresDoBanco)) {
            valoresArray = valoresDoBanco.map(String);
        } else if (typeof valoresDoBanco === 'string') {
            try {
                const parsed = JSON.parse(valoresDoBanco);
                valoresArray = Array.isArray(parsed) ? parsed.map(String) : String(valoresDoBanco).split(/&&|\|\||,/);
            } catch (e) {
                valoresArray = String(valoresDoBanco).split(/&&|\|\||,/).map(s => s.trim());
            }
        }
    }

    let qtdSelecionados = 0;

    Array.from(select.options).forEach(opt => {
        if (opt.value && valoresArray.includes(String(opt.value))) {
            opt.selected = true;
            qtdSelecionados++;
        } else {
            opt.selected = false;
        }
    });

    return qtdSelecionados;
}

window.preencherInputNatureza = function(natureza_id) {
    const inputNatureza = document.getElementById('buscarNatureza');

    if (!natureza_id) {
        window.naturezaRelacionada = null;
        if (inputNatureza) inputNatureza.value = "";
        return;
    }

    const naturezaEncontrada = window.listaDeNaturezas?.find(n => String(n.id) === String(natureza_id));

    if (naturezaEncontrada) {
        window.naturezaRelacionada = naturezaEncontrada;
        if (inputNatureza) inputNatureza.value = naturezaEncontrada.natureza;
        console.log(`[Edição] Natureza vinculada automaticamente: | ID: ${window.naturezaRelacionada.id} | NATUREZA: ${window.naturezaRelacionada.natureza} |`);
    } else {
        window.naturezaRelacionada = null;
        if (inputNatureza) inputNatureza.value = "";
    }
};

window.entregarDadosParaEdicao = function(idItem, estadoEdicao, tipoTabela) {
    const _categoriaID = obterIdCategoriaAtiva();

    if (estadoEdicao === EditState.CATEG) {
        const nomeEditado = document.getElementById("categoriaNome")?.value.trim() || "";
        const textoEditado = document.getElementById("inputCategResultado")?.value.trim() || "";

        return {
            nomeCateg: nomeEditado,
            textoResultado: textoEditado,
            natureza: window.naturezaRelacionada?.id || null
        };
    }

    if (estadoEdicao === EditState.CARD) {
        const _textoResultado = document.getElementById("inputTextoResultado")?.value.trim() || "";

        if (tipoTabela === 'lista_formulario') {
            const _nomeCampo = document.getElementById("inputListaNome")?.value.trim() || "";
            const selectOculto = document.getElementById("selectRegraOculto");
            const valoresOcultosSelecionados = selectOculto ? Array.from(selectOculto.selectedOptions).map(opt => opt.value).filter(v => v !== "") : [];
            const checkboxOperador = document.getElementById("checkboxRegraOcultoOperador");
            const operadorOculto = (checkboxOperador && !checkboxOperador.checked) ? "||" : "&&";
            const _ocultoAte = valoresOcultosSelecionados.length > 0 ? valoresOcultosSelecionados.join(` ${operadorOculto} `) : null;

            return {
                categoriaId: _categoriaID,
                nomeCampo: _nomeCampo,
                ocultoAte: _ocultoAte
            };
        }

        if (tipoTabela === 'lista_opcao') {
            const _nomeCampo = document.getElementById("inputNomeOpcao")?.value.trim() || "";

            return {
                categoriaId: _categoriaID,
                nomeCampo: _nomeCampo,
                textoResultado: _textoResultado,
                natureza: window.naturezaRelacionada?.id || null,
                aditivoTexto: document.getElementById("inputAditivoTexto")?.value.trim() || null,
                aditivoPosicao: document.getElementById("selectAditivoPosicao")?.value || null
            };
        }

        const _nomeCampo = document.getElementById("inputNomeOpcao")?.value.trim() || "";
        const selectOculto = document.getElementById("selectRegraOculto");
        const valoresOcultosSelecionados = selectOculto ? Array.from(selectOculto.selectedOptions).map(opt => opt.value).filter(v => v !== "") : [];
        const checkboxOperador = document.getElementById("checkboxRegraOcultoOperador");
        const operadorOculto = (checkboxOperador && !checkboxOperador.checked) ? "||" : "&&";
        const _ocultoAte = valoresOcultosSelecionados.length > 0 ? valoresOcultosSelecionados.join(` ${operadorOculto} `) : null;

        return {
            categoriaId: _categoriaID,
            nomeCampo: _nomeCampo,
            textoResultado: _textoResultado,
            ocultoAte: _ocultoAte,
            natureza: window.naturezaRelacionada?.id || null,
            aditivoTexto: document.getElementById("inputAditivoTexto")?.value.trim() || null,
            aditivoPosicao: document.getElementById("selectAditivoPosicao")?.value || null
        };
    }

    return null;
};
//#endregion

//#region EXCLUSAO

window.abrirExclusaoCategoria = async function(evento) {
    if (window.estadoAtual !== EstadoFluxo.EDITANDO || currentEditState !== EditState.DEFAULT) return;
    evento?.preventDefault();

    const idCateg = obterIdCategoriaAtiva();
    if (!idCateg) {
        window.mostrarToast("Nenhuma categoria válida selecionada.");
        return;
    }

    const inputCategoria = document.getElementById("categoria");
    const nomeCategoria = window.categoriaSelecionada?.nome || inputCategoria?.value || "esta categoria";

    if (!confirm(`Tem certeza que deseja EXCLUIR a categoria "${String(nomeCategoria).toUpperCase()}"?\n\nIsso apagará a categoria permanentemente do banco de dados.\nEsta ação NÃO PODE ser desfeita.`)) {
        return;
    }

    try {
        const sucesso = await db.deletarCategoria(idCateg);
        if (sucesso) {
            window.mostrarToast("Categoria excluída com sucesso!");
            await window.limparInterfaceModoEdicao();
            if (inputCategoria) {
                inputCategoria.value = "";
                inputCategoria.dataset.selectedId = "";
            }
            window.categoriaSelecionada = null;
            window.camposDaCategoria = [];
            window.listasDaCategoria = [];
            window.limparTodosBlocoTexto?.();
            await db.carregarCategorias();
        }
    } catch (error) {
        console.error("Erro ao excluir categoria:", error);
        window.mostrarToast("Erro ao excluir categoria.");
    }
};

window.abrirExclusaoCard = async function(evento) {
    if (window.estadoAtual !== EstadoFluxo.EDITANDO || currentEditState !== EditState.DEFAULT) return;
    evento?.preventDefault();
    evento?.stopPropagation();

    const contentDiv = evento.currentTarget.closest('.grid-stack-item-content');
    if (!contentDiv) return;

    const idCard = contentDiv.getAttribute('data-id');
    const tabela = contentDiv.getAttribute('data-tabela') || 'campos_formulario';
    if (!idCard) return;

    if (!confirm("Tem certeza que deseja EXCLUIR este card permanentemente?")) {
        return;
    }

    try {
        let sucesso = false;
        if (tabela === 'lista_formulario') {
            sucesso = await db.deletarListaDB(idCard);
        } else {
            sucesso = await db.deletarCampoNormalDB(idCard);
        }

        if (sucesso) {
            window.mostrarToast("Card excluído com sucesso!");
            const idCateg = obterIdCategoriaAtiva();
            if (idCateg) {
                await db.carregarDadosDaCategoria(idCateg);
                window.atualizarFormulario?.();
                window.reaplicarEventosModoEdicao();
            }
        }
    } catch (error) {
        console.error("Erro ao excluir card:", error);
        window.mostrarToast("Erro ao excluir card.");
    }
};
//#endregion