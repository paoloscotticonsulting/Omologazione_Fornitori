"""Genera migrations/0002_seed.sql dal questionario Excel (trascritto qui con tipi,
condizioni e testi informativi). Rieseguire solo per rigenerare il seed iniziale."""
import json, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'migrations', '0002_seed.sql')

SECTIONS = [
    # code, parent, it, en, sort, conditions
    ('FIN', None, 'Amministrazione e finanza', 'Finance', 10, None),
    ('CSR', None, 'Sostenibilità e responsabilità sociale', 'Sustainability and CSR', 20, None),
    ('HR', None, 'Risorse umane', 'Human resources', 30, None),
    ('HSE', None, 'Salute, sicurezza e ambiente', 'Health, safety and environment', 40, None),
    ('HSE-AMB', 'HSE', 'Ambiente', 'Environment', 41, [{'q': 'HSE-001', 'op': 'neq', 'v': 'SI'}]),
    ('HSE-SIC', 'HSE', 'Sicurezza', 'Safety', 42, [{'q': 'HSE-013', 'op': 'neq', 'v': 'SI'}]),
    ('REG', None, 'Regolatorio', 'Regulatory', 50, None),
    ('QA', None, 'Qualità', 'Quality', 60, None),
    ('LEGAL', None, 'Legale e compliance', 'Legal and compliance', 70, None),
]

QS = []
counters = {}


def q(section, text, type_, req=False, help_=None, opts=None, cond=None, tags='',
      default=None, group=None, top=None):
    top = top or section.split('-')[0]
    counters[top] = counters.get(top, 0) + 1
    code = f"{top}-{counters[top]:03d}"
    QS.append(dict(code=code, section=section, text=text, type=type_, required=1 if req else 0,
                   help=help_, options=opts, conditions=cond, tags=tags, default=default,
                   group=group, sort=counters[top] * 10,
                   expiry=1 if type_ == 'file' else 0))
    return code


def yes(code):
    return [{'q': code, 'op': 'eq', 'v': 'SI'}]


def no(code):
    return [{'q': code, 'op': 'eq', 'v': 'NO'}]


def cert_children(section, parent, cert_name, top=None):
    q(section, f'Caricate il certificato {cert_name}', 'file', True,
      'Carica il certificato in corso di validità e indica la data di scadenza riportata sul documento.',
      cond=yes(parent), top=top)
    q(section, 'Entro quando intendete ottenere la certificazione?', 'date', False,
      'Indica la data prevista per il conseguimento della certificazione.', cond=no(parent), top=top)


# ---------------------------------------------------------------- FIN
q('FIN', 'Nome società', 'text', True,
  'Ragione sociale completa come risulta dalla visura camerale, inclusa la forma giuridica (es. S.p.A., S.r.l.).')
q('FIN', 'Sede legale', 'text', True,
  'Indirizzo completo della sede legale: via, numero civico, CAP, città, provincia e Paese.')
q('FIN', 'Sede operativa', 'text', False,
  'Indirizzo dello stabilimento o della sede da cui parte la fornitura, se diverso dalla sede legale.')
q('FIN', 'Resa (consegne)', 'text', True,
  'Condizione di resa della merce secondo Incoterms® 2020 (es. EXW, FCA, DAP, DDP) con il luogo di riferimento.')
q('FIN', 'Condizioni di pagamento', 'text', True,
  'Il valore precompilato corrisponde alle condizioni standard Chromavis. Modificalo solo se sono state concordate condizioni diverse con il nostro ufficio acquisti.',
  default='60 gg data fattura fine mese')
q('FIN', 'Lingua', 'text', False,
  'Lingua preferita per le comunicazioni commerciali e per la documentazione.')
q('FIN', 'Partita IVA', 'text', True,
  'Numero di partita IVA. Per i soggetti UE indicalo con il prefisso del Paese (es. IT01234567890).')
q('FIN', 'Codice fiscale', 'text', True,
  'Codice fiscale della società. Per le società italiane coincide spesso con la partita IVA.')
q('FIN', 'Valuta', 'select', True, 'Valuta in cui verranno emesse offerte e fatture.',
  opts={'options': ['EUR', 'USD', 'GBP', 'JPY', 'CNY', 'BRL', 'PLN', 'UAH']})
q('FIN', 'Ufficio registrato', 'text', True,
  'Ufficio del Registro delle Imprese (Camera di Commercio) presso cui la società è iscritta.')
q('FIN', 'Registro delle Imprese', 'text', True,
  'Numero di iscrizione al Registro delle Imprese o numero REA. Per le società estere, il numero del registro equivalente.')
q('FIN', 'Certificato di Assicurazione Multirischio Professionale', 'file', True,
  'Certificato della polizza di responsabilità civile / multirischio professionale. Indica la data di scadenza della copertura.')
q('FIN', 'DUNS # (9 cifre)', 'text', False,
  'Codice D-U-N-S® di 9 cifre assegnato da Dun & Bradstreet, se disponibile.',
  opts={'pattern': r'^\d{9}$', 'patternMsg': 'Il codice DUNS è composto da 9 cifre.'})
q('FIN', 'ABI', 'text', True, 'Codice ABI a 5 cifre che identifica la banca.')
q('FIN', 'CAB', 'text', True, 'Codice CAB a 5 cifre che identifica la filiale della banca.')
q('FIN', 'IBAN', 'text', True, 'Codice IBAN completo del conto su cui accreditare i pagamenti.')
q('FIN', 'SWIFT', 'text', True, 'Codice SWIFT/BIC della banca (8 o 11 caratteri).')
q('FIN', 'Allegato originale della banca per il conto bancario', 'file', True,
  'Al fine di limitare il rischio di frode, verranno accettati solo gli originali: lettera della banca, datata e firmata, con le coordinate bancarie.')
q('FIN', 'Numero conto bancario', 'text', True, 'Numero del conto corrente su cui accreditare i pagamenti.')
q('FIN', 'Nome e indirizzo della banca', 'text', False,
  'Denominazione della banca e indirizzo della filiale presso cui è aperto il conto.')
q('FIN', 'Sono in uso società di factoring?', 'yesno', False,
  'Indica se i crediti verso Chromavis sono o potranno essere ceduti a una società di factoring.')
q('FIN', 'Contatti', 'contacts', True,
  'Si prega di compilare con nomi, numeri di telefono e indirizzi e-mail dei referenti per ciascuna funzione. Il referente della contabilità è obbligatorio.',
  opts={'roles': [{'label': r, 'required': r == 'Contabilità'} for r in
                  ['Vendite', 'Qualità', 'Contabilità', 'Regolatorio', 'Servizio clienti',
                   'Controllo qualità', 'Logistica']]})
q('FIN', 'Mail certificata (PEC)', 'email', True,
  'Indirizzo di posta elettronica certificata della società, usato per le comunicazioni con valore legale.')
p = q('FIN', 'Fornitore certificato ISO 37001 da enti riconosciuti?', 'yesno', False,
      'ISO 37001 è lo standard internazionale per i sistemi di gestione anticorruzione. La certificazione deve essere rilasciata da un ente accreditato.')
cert_children('FIN', p, 'ISO 37001')

# ---------------------------------------------------------------- CSR
p = q('CSR', 'Il fornitore è certificato SA8000 da enti riconosciuti?', 'yesno', True,
      'SA8000 è lo standard internazionale di responsabilità sociale su condizioni di lavoro e diritti dei lavoratori, promosso da Social Accountability International.')
cert_children('CSR', p, 'SA8000')
q('CSR', 'La vostra compagnia ha strategie di business e pratiche commerciali attente all’ambiente?', 'textarea', True,
  'Riporta esempi concreti e una breve descrizione delle pratiche con cui l’azienda riduce il proprio impatto ambientale.')
q('CSR', 'Avete procedure scritte che assicurano il rispetto dei diritti umani e gli standard lavorativi nazionali/internazionali nella vostra azienda, con particolare riferimento a lavoro forzato e minorile, non discriminazione, libertà di associazione e contrattazione collettiva, orari di lavoro, retribuzioni?', 'textarea', True,
  'Indica quali procedure esistono e a quali standard fanno riferimento (es. CCNL, convenzioni ILO, legislazioni nazionali e internazionali).')
q('CSR', 'Accettate di divulgare la fonte e l’indirizzo degli stabilimenti produttivi utilizzati per produrre i materiali che vendete al gruppo Chromavis?', 'yesno', False,
  'Chiediamo se siete disponibili a comunicarci ragione sociale e indirizzo degli stabilimenti in cui vengono prodotti i materiali forniti a Chromavis.')
q('CSR', 'Accettate di divulgare la fonte e l’indirizzo degli stabilimenti produttivi di tutti i materiali utilizzati nel prodotto finito acquistato dal gruppo Chromavis?', 'yesno', False,
  'Estende la domanda precedente alle materie prime e ai componenti contenuti nel prodotto finito che acquistiamo da voi.')
q('CSR', 'Accettate audit (etici, di sostenibilità, HSE e qualità) presso i vostri stabilimenti produttivi?', 'yesno', False,
  'Chromavis o soggetti da essa incaricati possono svolgere audit presso i vostri siti produttivi, con un preavviso concordato.')
p = q('CSR', 'La vostra azienda acquista olio di palma, mica, carnauba o altre materie prime controverse?', 'yesno', False,
      'Per materie prime controverse si intendono materiali con rischi noti di deforestazione o di violazione dei diritti umani nella filiera, come olio di palma e derivati, mica e cera carnauba.')
q('CSR', 'Quali materie prime controverse acquistate?', 'textarea', False,
  'Elenca le materie prime e, per ciascuna, l’utilizzo prevalente.', cond=yes(p))
q('CSR', 'Siete membri attivi della RSPO (Roundtable on Sustainable Palm Oil) o della RMI (Responsible Mica Initiative)? Se sì, fornire evidenza (certificato, numero di membership)', 'file', False,
  'Se siete membri attivi, carica il certificato o un documento che riporti il numero di membership.')
q('CSR', 'Vi impegnate a utilizzare olio di palma certificato sostenibile (CSPO) al 100%, mica proveniente da filiera tracciata e responsabile, o cera carnauba certificata FFL/UEBT?', 'yesno', False,
  'CSPO: olio di palma certificato secondo gli schemi RSPO. Per la cera carnauba si fa riferimento alle certificazioni Fair for Life (FFL) o Union for Ethical BioTrade (UEBT).')
q('CSR', 'Accettate di divulgare la supply chain relativa all’acquisto di CSPO (olio di palma certificato sostenibile), di materie prime contenenti mica fino alla miniera/Paese di origine, o di carnauba fino alla piantagione?', 'yesno', False,
  'Chiediamo la disponibilità a condividere la tracciabilità della filiera fino all’origine della materia prima.')
q('CSR', 'Il fornitore si impegna a fornire i seguenti dati relativi al packaging fornito: composizione/tipologia di materiale del packaging; presenza di PFAS; presenza di metalli pesanti (Pb+Cd+Hg+Cr VI < 100 mg/kg); dichiarazione di conformità ai requisiti essenziali PPWR (art. 39); % di materiale riciclato; % di riciclabilità; presenza di plastica monouso; presenza di inchiostri MOAH/MOSH?', 'yesno', False,
  'Riguarda i fornitori di packaging. I dati servono per la conformità al Regolamento (UE) 2025/40 sugli imballaggi (PPWR) e per le dichiarazioni ambientali verso i nostri clienti.')
q('CSR', 'La vostra azienda ha una dichiarazione di politica ambientale?', 'yesno', True,
  'Documento formale, approvato dalla direzione, che definisce impegni e principi dell’azienda in materia ambientale.')
q('CSR', 'La vostra azienda ha un piano di trasporto ecologico per le vostre attività?', 'textarea', False,
  'Riporta esempi ed eventualmente una descrizione delle pratiche: ottimizzazione dei carichi, mezzi a basse emissioni, trasporto intermodale, compensazioni.')
q('CSR', 'La vostra azienda è mai stata perseguita per non conformità in materia ambientale, di diritti umani o di sicurezza? (se sì, descrizione della non conformità e delle azioni correttive messe in pratica e/o programmate)', 'textarea', True,
  'Se l’azienda è stata oggetto di procedimenti, descrivi il caso e le azioni correttive. In caso contrario scrivi «No».')
q('CSR', 'La vostra azienda dispone di un sistema di gestione, o lo sta sviluppando, per valutare i rischi ambientali associati alla fase di produzione? (es. sistema di gestione ambientale certificato ISO 14001)', 'file', True,
  'Carica il certificato o la documentazione del sistema di gestione ambientale, anche se in fase di sviluppo.')
q('CSR', 'La vostra azienda ha stabilito target e obiettivi ambientali per migliorare le prestazioni ambientali? Se sì, fornirli per: consumo energetico; consumo idrico; rifiuti generati; emissioni di gas serra (GHG)', 'textarea', True,
  'Indica gli obiettivi con i valori e l’orizzonte temporale previsti per ciascun indicatore.')
q('CSR', 'La vostra azienda verifica annualmente le proprie prestazioni ambientali? (in particolare consumo energetico, consumo idrico, rifiuti generati, emissioni di gas serra (GHG))', 'textarea', True,
  'Descrivi come e con quale frequenza vengono misurati gli indicatori e, se disponibili, riporta i valori dell’ultimo anno.')
q('CSR', 'La vostra azienda effettua regolarmente test sulle emissioni nell’atmosfera (ad es. NOx, SOx, mercurio, inquinanti atmosferici pericolosi)?', 'yesno', False,
  'Si riferisce a campionamenti e analisi periodiche delle emissioni in atmosfera, interne o affidate a laboratori esterni.')
p = q('CSR', 'La vostra azienda dispone di un programma e/o di procedure per ridurre il consumo di acqua o per riutilizzare/riciclare l’acqua?', 'yesno', True,
      'Programmi o procedure per ridurre i prelievi idrici o per riutilizzare e riciclare l’acqua nei processi.')
q('CSR', 'Descrivete il programma e i risultati ottenuti', 'textarea', False,
  'Indica le misure adottate e, se disponibili, i dati che ne mostrano l’efficacia.', cond=yes(p))
p = q('CSR', 'La vostra azienda ha un programma e/o procedure per ridurre o eliminare l’inquinamento e i rifiuti in tutte le fasi operative?', 'yesno', True,
      'Programmi di prevenzione dell’inquinamento e di riduzione, riutilizzo o riciclo dei rifiuti nelle diverse fasi operative.')
q('CSR', 'Riportate esempi ed eventualmente una descrizione delle pratiche di riduzione/riciclo', 'textarea', False,
  'Indica le pratiche adottate e, se disponibili, i risultati raggiunti.', cond=yes(p))
p = q('CSR', 'Nel vostro sito esiste un responsabile incaricato delle questioni ambientali/etiche/CSR?', 'yesno', True,
      'Persona incaricata di seguire i temi ambientali, etici e di responsabilità sociale del sito.')
q('CSR', 'Indicate nome, cognome, e-mail e telefono del responsabile', 'textarea', False,
  'Il contatto verrà usato da Chromavis per le comunicazioni su temi ambientali, etici e CSR.', cond=yes(p))
q('CSR', 'Tutti i lavoratori (compresi quelli temporanei) sono formati sulle questioni ambientali rilevanti e su come essi stessi, in quanto individui, possono avere un impatto sull’ambiente?', 'yesno', True,
  'Formazione rivolta a tutto il personale, compresi i lavoratori temporanei, sugli aspetti ambientali significativi e sui comportamenti individuali corretti.')
q('CSR', 'Il vostro sito dispone di un sistema o di un processo per la valutazione dei rischi ambientali associati all’introduzione di nuovi materiali, processi o attività (o alla modifica di quelli esistenti)?', 'yesno', False,
  'Processo che valuta gli impatti ambientali prima di introdurre nuovi materiali, processi o attività, o di modificare quelli esistenti.')
p = q('CSR', 'Siete disponibili a effettuare l’assessment sulla piattaforma EcoVadis (o ne avete già effettuato uno)?', 'yesno', True,
      'EcoVadis è una piattaforma di valutazione della sostenibilità aziendale. Rispondi SÌ se siete disponibili a svolgere l’assessment o se ne avete già uno.')
q('CSR', 'Se avete già effettuato l’assessment, indicate il punteggio ottenuto', 'textarea', False,
  'Riporta il punteggio complessivo e la data della valutazione.', cond=yes(p))
q('CSR', 'Scorecard EcoVadis', 'file', False,
  'Carica la scorecard dell’ultima valutazione EcoVadis.', cond=yes(p))
q('CSR', 'Che tipo di assessment/certificazione avete ottenuto (o avete intenzione di ottenere) in merito alle pratiche sostenibili?', 'file', True,
  'Carica il certificato o il documento che attesta l’assessment o la certificazione di sostenibilità.', cond=no(p))
q('CSR', 'Il fornitore effettua regolarmente il monitoraggio delle proprie emissioni GHG (gas a effetto serra)? Se sì, fornire il valore delle emissioni Scope 1 e Scope 2 (market based + location based)', 'file', True,
  'Carica il documento con le emissioni Scope 1 e Scope 2, quest’ultimo calcolato sia con metodo market-based sia location-based, indicando l’anno di riferimento.')
q('CSR', 'Il fornitore pubblica regolarmente o ha pubblicato in passato un bilancio di sostenibilità / CSR Report? Si prega di fornire la versione più recente.', 'file', True,
  'Carica l’ultima versione pubblicata del bilancio di sostenibilità o del report CSR.')
q('CSR', 'Il fornitore valuta e gestisce i rischi sociali, ambientali ed etici nella catena di fornitura, inclusi i subfornitori (es. questionari, audit, codice di condotta fornitori, clausole contrattuali)? Descrivere brevemente.', 'textarea', True,
  'Descrivi gli strumenti usati per valutare fornitori e subfornitori su temi sociali, ambientali ed etici.')

# ---------------------------------------------------------------- HR
q('HR', 'Numero dipendenti', 'fields', True,
  'Indica il numero totale di dipendenti e la ripartizione tra personale diretto (produzione) e indiretto (uffici e servizi).',
  opts={'fields': ['Totale', 'Diretti', 'Indiretti'], 'numeric': True})
q('HR', 'Numero di stabilimenti produttivi di proprietà', 'number', True,
  'Numero di stabilimenti produttivi di proprietà della società.')
q('HR', 'Elencare i Paesi in cui sono localizzate le strutture di proprietà', 'textarea', True,
  'Elenca i Paesi in cui si trovano stabilimenti, magazzini e uffici di proprietà.')
q('HR', 'Avete attualmente un programma in essere atto a garantire che non sussistano né la tratta di esseri umani né forme di schiavitù nelle vostre operazioni e supply chain?', 'yesno', True,
  'Programma, policy o procedure che impediscono la tratta di esseri umani e ogni forma di schiavitù moderna nelle vostre attività e nella catena di fornitura.')
q('HR', 'Attualmente collaborate con una terza parte per identificare i rischi complessivi di schiavitù e tratta di esseri umani nella vostra supply chain? A titolo esemplificativo, la mappatura della vostra attuale supply chain e l’analisi dei Paesi da cui vi rifornite, dei prodotti o dei servizi che acquistate e dei rischi connessi all’approvvigionamento da questi Paesi o di un prodotto specifico', 'yesno', True,
  'Ad esempio una società di consulenza o di audit che mappa la vostra supply chain e analizza i rischi legati ai Paesi e ai prodotti di approvvigionamento.')
q('HR', 'Attualmente conducete audit indipendenti e senza preavviso al fine di valutare le vostre attività e quelle dei vostri fornitori?', 'yesno', True,
  'Audit svolti da enti indipendenti, senza preavviso, sulle vostre attività e su quelle dei vostri fornitori.')
q('HR', 'Il vostro programma di audit comprende l’audit delle fonti di reclutamento del personale, compresi gli intermediari di manodopera all’estero o le agenzie di collocamento all’estero che forniscono manodopera importata?', 'yesno', True,
  'Verifica delle agenzie e degli intermediari che reclutano il personale, inclusi quelli che forniscono manodopera dall’estero.')
q('HR', 'I vostri audit si basano su standard aziendali per i fornitori che includono clausole sulla schiavitù e la tratta di esseri umani?', 'yesno', True,
  'Indica se gli audit verificano standard per i fornitori che contengono clausole esplicite su schiavitù e tratta di esseri umani.')
q('HR', 'Avete previsto delle conseguenze per i fornitori che non rispettano tali standard?', 'yesno', True,
  'Ad esempio sospensione degli ordini, piani di rientro obbligatori o risoluzione del contratto.')
q('HR', 'Nel caso in cui vengano scoperte delle non conformità da parte dei vostri fornitori, avete un programma per porre rimedio a tali deviazioni?', 'yesno', True,
  'Programma che definisce come correggere le non conformità rilevate presso i fornitori: azioni correttive, tempi e verifiche.')
q('HR', 'Richiedete ai vostri fornitori diretti di certificare che tutti i materiali utilizzati nel vostro prodotto finale siano stati acquistati, lavorati e prodotti in conformità con le leggi sulla tratta di esseri umani e sulla schiavitù del Paese o dei Paesi in cui operano?', 'yesno', True,
  'Indica se richiedete ai fornitori diretti una dichiarazione formale di conformità a queste leggi.')
p = q('HR', 'Avete standard aziendali in materia di tratta di esseri umani e schiavitù per i vostri dipendenti e appaltatori?', 'yesno', True,
      'Standard aziendali applicati a dipendenti e appaltatori, ad esempio un codice etico o una policy specifica.')
q('HR', 'Indicate i vostri standard', 'textarea', False,
  'Riporta il nome dei documenti e una sintesi dei loro contenuti.', cond=yes(p))
p = q('HR', 'Disponete di standard e procedure interne per valutare la responsabilità dei vostri dipendenti e appaltatori per la mancata conformità degli stessi in materia di schiavitù e tratta di esseri umani?', 'yesno', True,
      'Procedure con cui l’azienda accerta eventuali responsabilità interne in caso di violazione.')
q('HR', 'Indicate i vostri standard e le vostre procedure', 'textarea', False,
  'Riporta il nome dei documenti e una sintesi dei loro contenuti.', cond=yes(p))
q('HR', 'Avete stabilito delle conseguenze per i vostri dipendenti e collaboratori per la mancata conformità a tali standard?', 'yesno', True,
  'Provvedimenti disciplinari o contrattuali previsti per dipendenti e collaboratori che violano tali standard.')
q('HR', 'I dipendenti, in particolare quelli responsabili della gestione della supply chain, sono stati formati per capire cosa sono la schiavitù e la tratta di esseri umani e come mitigarne il rischio nelle rispettive supply chain?', 'yesno', True,
  'Formazione specifica su schiavitù moderna e tratta di esseri umani, in particolare per chi gestisce acquisti e supply chain.')

# ---------------------------------------------------------------- HSE
p14 = q('HSE', 'Fornitore certificato ISO 14001 da ente accreditato?', 'yesno', False,
        'ISO 14001 è lo standard per i sistemi di gestione ambientale. Se rispondi SÌ, carica il certificato: la sezione «Ambiente» non va compilata.')
assert p14 == 'HSE-001'
q('HSE', 'Fornite una copia della certificazione ISO 14001', 'file', True,
  'Carica il certificato in corso di validità e indica la data di scadenza riportata sul documento.', cond=yes(p14))
q('HSE', 'Entro quando intendete ottenere la certificazione ISO 14001?', 'date', False,
  'Indica la data prevista per il conseguimento della certificazione.', cond=no(p14))
q('HSE-AMB', 'Il fornitore dichiara, sotto la propria responsabilità, di essere conforme alla normativa vigente in materia di gestione delle emissioni in atmosfera e di gestione degli scarichi idrici applicabili alle proprie attività?', 'yesno', True,
  'Dichiarazione di rispettare autorizzazioni e limiti applicabili per emissioni in atmosfera e scarichi idrici.')
q('HSE-AMB', 'Il fornitore dichiara, sotto la propria responsabilità, di essere conforme alla normativa vigente in materia di gestione dei rifiuti e di gestione degli scarichi idrici applicabili alle proprie attività?', 'yesno', True,
  'Dichiarazione di rispettare la normativa su classificazione, deposito, trasporto e smaltimento dei rifiuti e sugli scarichi idrici.')
q('HSE-AMB', 'Il fornitore ha valutato l’effettivo impatto ambientale sul suolo e sulle acque sotterranee a causa delle attività/operazioni in corso (contaminazione del suolo e/o delle acque sotterranee)?', 'yesno', False,
  'Indica se è stata svolta una valutazione, ad esempio un’indagine ambientale, sul possibile inquinamento di suolo e acque sotterranee del sito.')
q('HSE-AMB', 'Il vostro sito ha identificato i punti in cui le operazioni in loco potrebbero causare disturbi e/o fastidi alla collettività (ad esempio rumore, polveri, odori, disturbi visivi, rifiuti)?', 'yesno', False,
  'Indica se sono stati individuati gli aspetti delle attività che possono arrecare disturbo al vicinato.')
q('HSE-AMB', 'Il fornitore dispone di procedure documentate per garantire il controllo dei processi produttivi con l’obiettivo di ridurre gli impatti sull’ambiente?', 'yesno', False,
  'Procedure scritte di controllo dei processi produttivi finalizzate a ridurre gli impatti ambientali.')
q('HSE-AMB', 'Il fornitore dispone di sistemi o procedure per la gestione dei rifiuti prodotti?', 'yesno', False,
  'Sistemi o procedure per raccolta, separazione, deposito e avvio a smaltimento o recupero dei rifiuti.')
q('HSE-AMB', 'Il fornitore dispone di sistemi o procedure per la prevenzione dell’inquinamento e la gestione di sostanze pericolose e potenzialmente pericolose?', 'yesno', False,
  'Misure per prevenire sversamenti e inquinamento e per gestire in sicurezza le sostanze pericolose (es. bacini di contenimento, kit antisversamento).')
q('HSE-AMB', 'Negli ultimi 5 anni il fornitore è stato destinatario di provvedimenti interdittivi, sospensioni dell’attività o altri provvedimenti emessi dalle Autorità competenti per violazioni in materia di tutela dell’ambiente?', 'yesno', True,
  'Si riferisce a misure adottate dalle Autorità competenti per violazioni ambientali negli ultimi 5 anni.')
q('HSE-AMB', 'Il fornitore dichiara di accettare audit (etici, di sostenibilità, HSE e qualità) presso le proprie sedi e/o stabilimenti produttivi?', 'yesno', False,
  'Disponibilità ad accogliere audit di Chromavis presso le vostre sedi e i vostri stabilimenti.')
p45 = q('HSE', 'Fornitore certificato ISO 45001 da ente accreditato?', 'yesno', False,
        'ISO 45001 è lo standard per i sistemi di gestione della salute e sicurezza sul lavoro. Se rispondi SÌ, carica il certificato: la sezione «Sicurezza» non va compilata.')
assert p45 == 'HSE-013', p45
q('HSE', 'Fornite una copia della certificazione ISO 45001', 'file', True,
  'Carica il certificato in corso di validità e indica la data di scadenza riportata sul documento.', cond=yes(p45))
q('HSE', 'Entro quando intendete ottenere la certificazione ISO 45001?', 'date', False,
  'Indica la data prevista per il conseguimento della certificazione.', cond=no(p45))
q('HSE-SIC', 'Il fornitore dichiara, sotto la propria responsabilità, di essere conforme alla normativa vigente in materia di prevenzione incendi applicabile alle proprie attività?', 'yesno', True,
  'Dichiarazione di rispettare la normativa di prevenzione incendi applicabile alle proprie attività.')
q('HSE-SIC', 'Il fornitore dichiara, sotto la propria responsabilità, di essere conforme alla normativa vigente in materia di salute e sicurezza sul lavoro applicabile alle proprie attività?', 'yesno', True,
  'Dichiarazione di rispettare la normativa su salute e sicurezza sul lavoro (in Italia il D.Lgs. 81/2008).')
q('HSE-SIC', 'Il fornitore dichiara, sotto la propria responsabilità, di aggiornare la documentazione di Valutazione dei Rischi lavorativi?', 'yesno', True,
  'Impegno a mantenere aggiornato il Documento di Valutazione dei Rischi (DVR) o il documento equivalente.')
q('HSE-SIC', 'Il fornitore dispone di procedure documentate per garantire il controllo dei processi produttivi con l’obiettivo di ridurre gli impatti sulla sicurezza per le persone?', 'yesno', False,
  'Procedure scritte di controllo dei processi produttivi finalizzate a ridurre i rischi per le persone.')
q('HSE-SIC', 'Il fornitore dispone di un piano documentato per garantire la manutenzione periodica di macchinari e attrezzature usate durante il ciclo produttivo?', 'yesno', False,
  'Piano documentato di manutenzione periodica di macchinari e attrezzature del ciclo produttivo.')
q('HSE-SIC', 'Negli ultimi 5 anni il fornitore è stato destinatario di provvedimenti interdittivi, sospensioni dell’attività o altri provvedimenti emessi dalle Autorità competenti per violazioni in materia di salute e sicurezza sul lavoro?', 'yesno', True,
  'Si riferisce a misure adottate dalle Autorità competenti per violazioni in materia di salute e sicurezza negli ultimi 5 anni.')
q('HSE-SIC', 'Il fornitore dichiara di accettare audit (etici, di sostenibilità, HSE e qualità) presso le proprie sedi e/o stabilimenti produttivi?', 'yesno', False,
  'Disponibilità ad accogliere audit di Chromavis presso le vostre sedi e i vostri stabilimenti.')
p50 = q('HSE', 'Fornitore certificato ISO 50001 da ente accreditato?', 'yesno', False,
        'ISO 50001 è lo standard per i sistemi di gestione dell’energia.')
q('HSE', 'Fornite una copia della certificazione ISO 50001', 'file', True,
  'Carica il certificato in corso di validità e indica la data di scadenza riportata sul documento.', cond=yes(p50))
q('HSE', 'Entro quando intendete ottenere la certificazione ISO 50001?', 'date', False,
  'Indica la data prevista per il conseguimento della certificazione.', cond=no(p50))
G1 = 'Domande riferite alla sola fornitura di prodotti chimici e materie prime'
q('HSE', 'Il fornitore garantisce che tutte le Schede di Sicurezza (SDS) fornite a Chromavis sono conformi alla normativa vigente, aggiornate e rese disponibili in lingua italiana prima della prima fornitura e a seguito di ogni successivo aggiornamento?', 'yesno', True,
  'Le Schede di Sicurezza devono rispettare l’Allegato II del Regolamento REACH ed essere disponibili in italiano prima della prima fornitura e a ogni revisione.',
  tags='MATPRIME', group=G1)
q('HSE', 'Il fornitore dichiara e garantisce che tutte le sostanze e le miscele fornite a Chromavis sono conformi ai requisiti applicabili del Regolamento (CE) n. 1907/2006 (REACH), comprese le eventuali restrizioni (Allegato XVII) e gli obblighi di autorizzazione (Allegato XIV)?', 'yesno', True,
  'Conformità al Regolamento REACH, comprese le restrizioni dell’Allegato XVII e gli obblighi di autorizzazione dell’Allegato XIV.',
  tags='MATPRIME', group=G1)
G2 = 'Domande riferite alla sola fornitura di servizi in appalto svolti presso la sede Chromavis'
q('HSE', 'Il fornitore dichiara di essere in possesso dei requisiti di idoneità tecnico-professionale previsti dall’art. 26 del D.Lgs. 81/2008, adeguati alle attività oggetto dell’appalto, e si impegna a fornire la relativa documentazione su richiesta di Chromavis?', 'yesno', True,
  'Requisiti richiesti alle imprese che eseguono lavori o servizi in appalto all’interno dei siti Chromavis.',
  tags='SERVIZI', group=G2)
q('HSE', 'Il fornitore dichiara di essere in possesso di un Documento Unico di Regolarità Contributiva (DURC) in corso di validità e si impegna a mantenerlo valido per tutta la durata del rapporto contrattuale?', 'yesno', True,
  'Il DURC attesta la regolarità dei versamenti contributivi e assicurativi (INPS, INAIL) ed è valido 120 giorni dall’emissione.',
  tags='SERVIZI', group=G2)
q('HSE', 'Il fornitore dichiara di essere in possesso di adeguate coperture assicurative, comprese almeno la Responsabilità Civile verso Terzi (RCT) e la Responsabilità Civile verso Prestatori di Lavoro (RCO), con massimali adeguati alle attività oggetto dell’appalto, e si impegna a mantenerle valide per tutta la durata del rapporto contrattuale?', 'yesno', True,
  'Polizze RCT e RCO con massimali proporzionati alle attività svolte presso Chromavis.',
  tags='SERVIZI', group=G2)
q('HSE', 'Il fornitore si impegna a collaborare con Chromavis ai fini della valutazione e della gestione dei rischi da interferenza, fornendo tempestivamente tutte le informazioni e la documentazione necessarie alla predisposizione e all’aggiornamento del DUVRI (ove applicabile)?', 'yesno', True,
  'Il DUVRI (Documento Unico di Valutazione dei Rischi da Interferenze) è predisposto dal committente per gestire i rischi dovuti alla compresenza di più imprese.',
  tags='SERVIZI', group=G2)

# ---------------------------------------------------------------- REG
p = q('REG', 'Nel vostro processo industriale utilizzate, o vendete direttamente sul mercato, minerali di conflitto?', 'yesno', True,
      'Per minerali di conflitto si intendono stagno, tantalio, tungsteno e oro (3TG) provenienti da aree di conflitto o ad alto rischio (Regolamento UE 2017/821).')
q('REG', 'Se acquistate minerali di conflitto, richiedete ai vostri fornitori di divulgare il Paese di origine e se l’approvvigionamento di tali materiali può aver favorito gruppi armati non statali nella RDC o RDC+9?', 'yesno', True,
  'RDC: Repubblica Democratica del Congo. RDC+9: la RDC e i nove Paesi confinanti.', cond=yes(p))
q('REG', 'Avete una politica aziendale sui minerali di conflitto?', 'yesno', True,
  'Politica formale sull’approvvigionamento responsabile dei minerali di conflitto.')
q('REG', 'Richiedete ai fornitori da cui acquistate componenti o materie prime che possono contenere 3TG di approvvigionarsi solo da fonti conflict-free?', 'yesno', True,
  '3TG: stagno, tantalio, tungsteno e oro. Conflict-free: provenienti da fonti che non finanziano gruppi armati.')
q('REG', 'Per i materiali: le sostanze sono registrate ai sensi del regolamento REACH, ove applicabile?', 'yesno', True,
  'Le sostanze fabbricate o importate nell’UE in quantità pari o superiori a 1 tonnellata/anno devono essere registrate presso l’ECHA.')
q('REG', 'Avete un rappresentante esclusivo REACH (Only Representative)?', 'yesno', True,
  'Il rappresentante esclusivo è il soggetto stabilito nell’UE che adempie agli obblighi REACH per conto di un fabbricante extra-UE.')
q('REG', 'Per i packaging: tutti i componenti sono conformi al regolamento REACH?', 'yesno', False,
  'Riguarda i fornitori di packaging: conformità di tutti i componenti al Regolamento REACH, incluse le restrizioni dell’Allegato XVII.')
q('REG', 'Vi tenete aggiornati sugli aggiornamenti e gli sviluppi normativi in materia di imballaggi?', 'yesno', False,
  'Indica se monitorate l’evoluzione normativa sugli imballaggi, ad esempio il Regolamento (UE) 2025/40 (PPWR).')
q('REG', 'Vi impegnate a informarci qualora siano presenti sostanze incluse nell’elenco delle sostanze estremamente preoccupanti (SVHC) in concentrazioni superiori allo 0,1%?', 'yesno', False,
  'Le SVHC sono le sostanze della Candidate List ECHA. L’obbligo di comunicazione scatta oltre lo 0,1% in peso per articolo (art. 33 REACH).')
q('REG', 'I vostri ingredienti sono conformi al Regolamento (CE) n. 1223/2009?', 'yesno', True,
  'Regolamento europeo sui prodotti cosmetici, inclusi gli allegati con le sostanze vietate o soggette a restrizioni.')
q('REG', 'Monitorate gli sviluppi normativi?', 'yesno', True,
  'Indica se avete un processo per seguire l’evoluzione delle normative applicabili ai materiali forniti.')
q('REG', 'Vi impegnate a fornire tutta la documentazione normativa relativa agli articoli/materiali acquistati?', 'yesno', True,
  'Ad esempio schede tecniche e di sicurezza, dichiarazioni REACH e CLP, allergeni, impurezze, origine e conformità cosmetica.')

# ---------------------------------------------------------------- QA
q('QA', 'Di quali certificazioni dispone l’azienda?', 'textarea', True,
  'Elenca le certificazioni possedute (es. ISO 9001, ISO 22716, ISO 14001, ISO 45001) con ente di certificazione e scadenza.')
q('QA', 'Disponete di un sistema di gestione della qualità? (procedure, metodi, documentazione…)', 'yesno', True,
  'Insieme documentato di procedure, metodi e registrazioni con cui l’azienda garantisce e controlla la qualità di prodotti e servizi.')
q('QA', 'Organigramma', 'file', True, 'Carica l’organigramma aziendale aggiornato con le principali funzioni e i relativi responsabili.')
q('QA', 'Vengono subappaltate delle fasi di processo?', 'yesno', True,
  'Indica se alcune fasi del processo produttivo vengono affidate a terzi.')
q('QA', 'Accettate audit da parte dei clienti nei vostri stabilimenti?', 'yesno', True,
  'Disponibilità ad accogliere audit di qualità condotti dai clienti presso i vostri stabilimenti.')
q('QA', 'Fornite il certificato ISO 22716', 'file', True,
  'ISO 22716 definisce le Good Manufacturing Practices (GMP) per i prodotti cosmetici.', tags='SUBCONTRACTOR')

# ---------------------------------------------------------------- LEGAL
q('LEGAL', 'Visura camerale aggiornata', 'file', True,
  'Visura della Camera di Commercio aggiornata. Per le società estere, un estratto equivalente del registro delle imprese.')
q('LEGAL', 'Indicate il Titolare Effettivo della società ai sensi della normativa antiriciclaggio', 'textarea', True,
  'Il titolare effettivo è la persona fisica che, in ultima istanza, possiede o controlla la società (in Italia D.Lgs. 231/2007). Indica nome, cognome e quota o ruolo.')
p = q('LEGAL', 'La società figura nelle liste sanzionatorie internazionali o ha collegamenti con soggetti sanzionati o ad alto rischio?', 'yesno', True,
      'Ad esempio le liste dell’Unione Europea, delle Nazioni Unite, dell’OFAC (USA) e di HM Treasury (Regno Unito).')
q('LEGAL', 'Spiegate cosa e perché', 'textarea', False,
  'Descrivi la situazione e i soggetti coinvolti.', cond=yes(p))
p = q('LEGAL', 'La società adotta una policy anticorruzione?', 'yesno', True,
      'Documento con cui la società vieta e previene ogni forma di corruzione, attiva e passiva, verso soggetti pubblici e privati.')
q('LEGAL', 'Caricate la policy anticorruzione o il relativo certificato', 'file', True,
  'Carica il documento in vigore.', cond=yes(p))
p = q('LEGAL', 'La società adotta una policy whistleblowing?', 'yesno', True,
      'Procedura per la segnalazione di illeciti che tutela la riservatezza del segnalante (in Italia D.Lgs. 24/2023).')
q('LEGAL', 'Caricate la policy whistleblowing o il relativo certificato', 'file', True,
  'Carica il documento in vigore.', cond=yes(p))
p = q('LEGAL', 'La società adotta un Codice Etico?', 'yesno', True,
      'Documento che definisce valori e regole di comportamento della società verso dipendenti, clienti, fornitori e collettività.')
q('LEGAL', 'Caricate il Codice Etico o il relativo certificato', 'file', True,
  'Carica il documento in vigore.', cond=yes(p))
q('LEGAL', 'Sono in corso contro la società procedure concorsuali o di insolvenza?', 'yesno', True,
  'Ad esempio liquidazione giudiziale, concordato preventivo, liquidazione coatta amministrativa o procedure equivalenti all’estero.')
q('LEGAL', 'La società adotta un Modello Organizzativo ai sensi del D.Lgs. 231/2001?', 'yesno', True,
  'Il Modello 231 è il sistema di regole e controlli adottato dalle società italiane per prevenire i reati che comportano la responsabilità amministrativa dell’ente.')
q('LEGAL', 'Prendete visione del Modello Organizzativo ai sensi del D.Lgs. 231/2001 adottato da Chromavis S.p.A.', 'acknowledge', True,
  'Scarica e leggi il Manuale del Modello 231 di Chromavis. Confermando dichiari di averne preso visione.',
  opts={'doc_it': '/docs/chromavis-modello-231-it.pdf', 'doc_en': '',
        'label_it': 'Dichiaro di aver preso visione del Modello 231 di Chromavis S.p.A.'})
q('LEGAL', 'Confermate l’assenza di condanne a carico della società per reati rilevanti ai sensi del D.Lgs. 231/2001?', 'yesno', True,
  'Rispondi SÌ per confermare che la società non ha subito condanne, anche non definitive, o patteggiamenti per i reati previsti dal D.Lgs. 231/2001.')


TYPES = [('CONSULTING', ''), ('CONSUMABLES', ''), ('EMPL.+TEMP STAFF WELFARE+COST', ''), ('EXTERNAL IT', ''),
         ('JOURNAL OR PORTAL SUBSCRIPT', ''), ('LABORATORY & PRODUCTION', ''), ('MAINTENANCE AND INVESTMENTS', ''),
         ('PACK', ''), ('RAW_MATERIALS', 'MATPRIME'), ('SUBCONTRACTORS', 'SUBCONTRACTOR'), ('TRANSPORT', ''),
         ('UTILITIES', ''), ('WORKING CLOTHES', '')]


def sql(v):
    if v is None:
        return 'NULL'
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, (dict, list)):
        v = json.dumps(v, ensure_ascii=False)
    return "'" + str(v).replace("'", "''") + "'"


lines = ['-- Seed iniziale generato da scripts/build_seed.py', '']
for c, parent, it, en, sort, cond in SECTIONS:
    lines.append(f"INSERT INTO sections (code,parent_code,label_it,label_en,sort,conditions) VALUES ({sql(c)},{sql(parent)},{sql(it)},{sql(en)},{sort},{sql(cond)});")
lines.append('')
lines.append("INSERT INTO users (email,name,is_admin) VALUES ('paolo.scotti@chromavis.com','Paolo Scotti',1);")
lines.append('')
lines.append('-- Tipologie fornitore (elenco valori del procurement)')
for i, (label, tags) in enumerate(TYPES):
    lines.append(f"INSERT INTO supplier_types (label,tags,sort) VALUES ({sql(label)},{sql(tags)},{(i+1)*10});")
lines.append('')
for x in QS:
    lines.append(
        'INSERT INTO questions (code,section_code,group_label,sort,type,text_it,help_it,options,default_value,required,tags,conditions,requires_expiry) VALUES ('
        + ','.join(sql(v) for v in [x['code'], x['section'], x['group'], x['sort'], x['type'], x['text'], x['help'],
                                     x['options'], x['default'], x['required'], x['tags'], x['conditions'], x['expiry']])
        + ');')
open(OUT, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print(len(QS), 'domande scritte in', OUT)
REQ_FILES = [x['code'] for x in QS if x['type'] == 'file' and x['required'] and x['conditions'] and x['conditions'][0]['op'] == 'eq' and x['conditions'][0]['v'] == 'SI']
print('allegati obbligatori se SI:', REQ_FILES)
