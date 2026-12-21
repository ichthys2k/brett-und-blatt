/*
 * Plasma-Widget „Brezelbach“ (#1028): die Brezel von Brett & Blatt in der Kontrollleiste. Klick backt eine Brezel,
 * Mittelklick öffnet die Brezelstube, das Ausklappfenster zeigt Schwarzes Brett und offene Runden. Alle Regeln und der
 * Abgleich über den Spielerpass stecken in `logic.js` (gebaut aus `apps/plasma/src`); hier nur Anzeige, Zeitgeber und Ablage.
 */
import QtQuick
import QtQuick.Layouts
import QtQuick.LocalStorage
import org.kde.plasma.plasmoid
import org.kde.plasma.core as PlasmaCore
import org.kde.plasma.components as PlasmaComponents
import org.kde.plasma.extras as PlasmaExtras
import org.kde.kirigami as Kirigami
import org.kde.notification
import "logic.js" as Logic

PlasmoidItem {
    id: root

    property var store: null
    property var link: Logic.Bub.readLink(Plasmoid.configuration.connectCode)
    property var view: null
    property bool syncing: false
    property bool syncAgain: false
    property int pressCount: 0
    // Hängt ein Abgleich (z. B. weil der Rechner mitten in der Anfrage eingeschlafen ist), zählt nur die neueste Runde.
    property int syncRound: 0
    property double syncStarted: 0
    property double lastTick: Date.now()
    property var openRequests: []

    /** So lange darf ein Abgleich dauern, dann gilt er als hängengeblieben. */
    readonly property int syncLimitMs: 60 * 1000
    /** Liegen zwischen zwei Sekundentakten mehr als 30 s, hat der Rechner geschlafen. */
    readonly property int sleepGapMs: 30 * 1000

    readonly property string storeKey: "store-" + Plasmoid.id

    toolTipMainText: view ? view.tooltipMain : "Mutschelbach"
    toolTipSubText: view ? view.tooltipSub : ""
    Plasmoid.icon: Qt.resolvedUrl("../images/brezel.png")
    Plasmoid.status: PlasmaCore.Types.ActiveStatus
    preferredRepresentation: compactRepresentation

    // ------------------------------------------------------------ Ablage (SQLite von Qt, je Widget ein Eintrag)

    function db() {
        return LocalStorage.openDatabaseSync("BrezelbachWidget", "1.0", "Mutschelbach-Widget", 200000);
    }

    function loadSaved() {
        let json = null;
        db().transaction(function (tx) {
            tx.executeSql("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)");
            const rows = tx.executeSql("SELECT v FROM kv WHERE k = ?", [storeKey]);
            if (rows.rows.length > 0) json = rows.rows.item(0).v;
        });
        return json;
    }

    function persist() {
        const json = Logic.Bub.saveStore(store);
        db().transaction(function (tx) {
            tx.executeSql("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)");
            tx.executeSql("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)", [storeKey, json]);
        });
    }

    function update(next) {
        store = next;
        refresh();
        saveTimer.restart();
    }

    function refresh() {
        view = Logic.Bub.display(store, link, Date.now());
    }

    // ------------------------------------------------------------ Handlungen

    function xhr() {
        const x = new XMLHttpRequest();
        openRequests = openRequests.filter(function (r) { return r.readyState !== 4; }).concat([x]);
        return x;
    }

    /** Bricht alle laufenden Anfragen ab und gibt den Abgleich frei; späte Antworten alter Runden zählen nicht mehr. */
    function resetRequests() {
        const pending = openRequests;
        openRequests = [];
        syncRound++;
        syncing = false;
        syncAgain = false;
        for (let i = 0; i < pending.length; i++) {
            try { pending[i].abort(); } catch (e) {}
        }
    }

    /** Nach dem Aufwachen: sofort abgleichen und nachfragen, und gleich noch einmal, falls das Netz noch nicht da war. */
    function wokeUp() {
        resetRequests();
        syncNow();
        pollNow();
        wakeRetry.restart();
    }

    function openUrl(url) {
        Qt.openUrlExternally(url);
    }

    function openPage(path) {
        if (store && store.news > 0) update(Object.assign({}, store, { news: 0 }));
        openUrl(Logic.Bub.pageUrl(link, path));
    }

    function bakeOne() {
        const mode = Logic.Bub.modeOf(link);
        if (mode === "unconnected") {
            Plasmoid.internalAction("configure").trigger();
            return;
        }
        if (mode !== "ready") {
            openPage("/#/brezelbach");
            return;
        }
        pressCount++;
        update(Logic.Bub.bake(store, link, Date.now()));
        syncSoon.restart();
    }

    function syncNow() {
        if (!link || !store || !store.pass) return;
        if (syncing && Date.now() - syncStarted < syncLimitMs) {
            syncAgain = true;
            return;
        }
        if (syncing) resetRequests();
        const round = ++syncRound;
        syncing = true;
        syncStarted = Date.now();
        const passAtStart = store.pass;
        Logic.Bub.sync(store, link, xhr).then(function (result) {
            if (round !== syncRound) return;
            syncing = false;
            if (store.pass === passAtStart) update(Logic.Bub.applySync(store, result, Date.now()));
            if (syncAgain || store.pending > 0) {
                syncAgain = false;
                syncSoon.restart();
            }
        }, function (message) {
            if (round !== syncRound) return;
            syncing = false;
            syncAgain = false;
            update(Logic.Bub.syncFailed(store, message));
            syncRetry.restart();
        });
    }

    function pollNow() {
        const server = link ? link.server : "https://brett-und-blatt.lipponer.workers.dev";
        Logic.Bub.poll(server, xhr).then(function (result) {
            const done = Logic.Bub.applyPoll(store, link, result, Date.now(), Plasmoid.configuration.notify);
            update(done.store);
            for (let i = 0; i < done.notices.length; i++) notify(done.notices[i]);
        }, function () {});
    }

    function notify(notice) {
        const n = noticeComponent.createObject(root, { title: notice.title, text: notice.message, url: notice.url, join: notice.join === true });
        n.sendEvent();
    }

    function applyLink() {
        link = Logic.Bub.readLink(Plasmoid.configuration.connectCode);
        if (!store) return;
        update(Logic.Bub.connect(store, link));
        syncNow();
        pollNow();
    }

    Connections {
        target: Plasmoid.configuration
        function onConnectCodeChanged() { root.applyLink(); }
    }

    Component.onCompleted: {
        store = Logic.Bub.loadStore(loadSaved(), Plasmoid.id + "/" + Date.now() + "/" + Math.random());
        applyLink();
        refresh();
    }

    Component.onDestruction: {
        if (store) persist();
    }

    Component {
        id: noticeComponent
        Notification {
            id: note
            property string url: ""
            property bool join: false
            componentName: "plasma_workspace"
            eventId: "notification"
            iconName: "applications-games"
            autoDelete: true
            defaultAction: NotificationAction {
                label: note.join ? "Mitspielen" : "Öffnen"
                onActivated: root.openPage(note.url.replace(/^https?:\/\/[^\/]+/, ""))
            }
            actions: note.join ? [joinAction] : []
            property NotificationAction joinAction: NotificationAction {
                label: "🚪 Mitspielen"
                onActivated: root.openUrl(note.url)
            }
        }
    }

    // ------------------------------------------------------------ Zeitgeber

    Timer { id: saveTimer; interval: 2000; onTriggered: root.persist() }
    Timer { id: syncSoon; interval: 3000; onTriggered: root.syncNow() }
    // Anzeige des wachsenden Vorrats; erkennt nebenbei das Aufwachen aus Standby oder Ruhezustand
    Timer {
        interval: 1000; running: true; repeat: true
        onTriggered: {
            const now = Date.now();
            const slept = now - root.lastTick > root.sleepGapMs;
            root.lastTick = now;
            if (root.store) root.refresh();
            if (slept) root.wokeUp();
        }
    }
    // Zweiter Versuch nach dem Aufwachen und nach einem gescheiterten Abgleich (Netz oft noch nicht da)
    Timer { id: wakeRetry; interval: 20 * 1000; onTriggered: { root.syncNow(); root.pollNow(); } }
    Timer { id: syncRetry; interval: 60 * 1000; onTriggered: root.syncNow() }
    // Abgleich alle 5 Minuten, Runden und Brett jede Minute
    Timer { interval: 5 * 60 * 1000; running: true; repeat: true; onTriggered: root.syncNow() }
    Timer { interval: 60 * 1000; running: true; repeat: true; onTriggered: root.pollNow() }

    // ------------------------------------------------------------ Menü

    Plasmoid.contextualActions: [
        PlasmaCore.Action {
            text: "Mutschelstube öffnen"
            icon.name: "go-home"
            onTriggered: root.openPage("/#/brezelbach")
        },
        PlasmaCore.Action {
            text: "Schwarzes Brett und offene Runden"
            icon.name: "view-list-details"
            onTriggered: root.expanded = true
        },
        PlasmaCore.Action {
            text: "Jetzt abgleichen"
            icon.name: "view-refresh"
            enabled: root.link !== null
            onTriggered: { root.syncNow(); root.pollNow(); }
        }
    ]

    // ------------------------------------------------------------ Darstellung

    compactRepresentation: MouseArea {
        id: compact
        readonly property bool vertical: Plasmoid.formFactor === PlasmaCore.Types.Vertical
        Layout.minimumWidth: vertical ? -1 : row.implicitWidth
        Layout.minimumHeight: vertical ? row.implicitHeight : -1
        acceptedButtons: Qt.LeftButton | Qt.MiddleButton
        hoverEnabled: true
        Accessible.name: root.view ? root.view.tooltipMain + ". " + root.view.tooltipSub : "Mutschelbach"
        Accessible.role: Accessible.Button
        onClicked: function (mouse) {
            if (mouse.button === Qt.MiddleButton) root.openPage("/#/brezelbach");
            else root.bakeOne();
        }

        GridLayout {
            id: row
            anchors.centerIn: parent
            flow: compact.vertical ? GridLayout.TopToBottom : GridLayout.LeftToRight
            columnSpacing: Kirigami.Units.smallSpacing
            rowSpacing: 0

            Image {
                id: pretzel
                source: "../images/brezel.png"
                Layout.preferredWidth: Math.min(compact.vertical ? compact.width : compact.height, Kirigami.Units.iconSizes.medium)
                Layout.preferredHeight: Layout.preferredWidth
                Layout.alignment: Qt.AlignHCenter
                fillMode: Image.PreserveAspectFit
                smooth: true
                opacity: root.view && root.view.mode !== "ready" ? 0.55 : 1

                SequentialAnimation {
                    id: press
                    NumberAnimation { target: pretzel; property: "scale"; to: 0.82; duration: 70 }
                    NumberAnimation { target: pretzel; property: "scale"; to: 1; duration: 140; easing.type: Easing.OutBack }
                }
                Connections {
                    target: root
                    function onPressCountChanged() { press.restart(); }
                }
            }

            PlasmaComponents.Label {
                text: root.view ? root.view.short : ""
                visible: text !== ""
                Layout.alignment: Qt.AlignHCenter
                font.bold: root.view && root.view.alert
                color: root.view && root.view.alert ? Kirigami.Theme.negativeTextColor : Kirigami.Theme.textColor
                font.pixelSize: compact.vertical ? Kirigami.Theme.smallFont.pixelSize : Kirigami.Theme.defaultFont.pixelSize
            }
        }
    }

    fullRepresentation: PlasmaExtras.Representation {
        Layout.preferredWidth: Kirigami.Units.gridUnit * 20
        Layout.preferredHeight: Kirigami.Units.gridUnit * 22
        collapseMarginsHint: true

        header: PlasmaExtras.PlasmoidHeading {
            RowLayout {
                anchors.fill: parent
                Image {
                    source: "../images/brezel.png"
                    Layout.preferredWidth: Kirigami.Units.iconSizes.medium
                    Layout.preferredHeight: Kirigami.Units.iconSizes.medium
                    fillMode: Image.PreserveAspectFit
                }
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 0
                    Kirigami.Heading {
                        level: 3
                        text: root.view && root.view.mode === "ready" ? root.view.stock + " Mutscheln" : "Mutschelbach"
                    }
                    PlasmaComponents.Label {
                        text: root.view ? (root.view.mode === "ready" ? root.view.rate + " · " : "") + root.view.status : ""
                        opacity: 0.7
                        font: Kirigami.Theme.smallFont
                        wrapMode: Text.Wrap
                        Layout.fillWidth: true
                    }
                }
                PlasmaComponents.Button {
                    text: "Backen"
                    icon.name: "list-add"
                    visible: root.view && root.view.mode === "ready"
                    onClicked: root.bakeOne()
                }
            }
        }

        contentItem: ColumnLayout {
            spacing: Kirigami.Units.smallSpacing

            PlasmaComponents.ItemDelegate {
                Layout.fillWidth: true
                icon.name: "view-pim-notes"
                text: root.view ? root.view.board : "Schwarzes Brett"
                onClicked: root.openPage("/#/brett")
            }

            Kirigami.Heading {
                level: 4
                text: "Offene Runden"
                Layout.leftMargin: Kirigami.Units.smallSpacing
            }

            PlasmaComponents.ScrollView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                ListView {
                    model: root.view ? root.view.rooms : []
                    clip: true
                    delegate: PlasmaComponents.ItemDelegate {
                        required property var modelData
                        width: ListView.view.width
                        text: modelData.label
                        onClicked: root.openUrl(modelData.url)
                    }
                    PlasmaExtras.PlaceholderMessage {
                        anchors.centerIn: parent
                        width: parent.width - Kirigami.Units.gridUnit * 2
                        visible: parent.count === 0
                        iconName: "games-config-board"
                        text: "Gerade keine offene Runde"
                        explanation: "Neue Runden meldet das Widget, solange Meldungen eingeschaltet sind."
                    }
                }
            }

            RowLayout {
                Layout.fillWidth: true
                PlasmaComponents.Button {
                    text: "Mutschelstube öffnen"
                    icon.name: "go-home"
                    Layout.fillWidth: true
                    onClicked: root.openPage("/#/brezelbach")
                }
                PlasmaComponents.Button {
                    text: root.link ? "Einstellungen" : "Verbinden"
                    icon.name: "configure"
                    onClicked: Plasmoid.internalAction("configure").trigger()
                }
            }
        }
    }
}
