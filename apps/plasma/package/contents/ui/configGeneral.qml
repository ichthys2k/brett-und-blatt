// Einstellungen des Widgets (#1028): Verbindungscode aus der Brezelstube und Meldungen.
import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import "logic.js" as Logic

KCM.SimpleKCM {
    property alias cfg_connectCode: codeField.text
    property alias cfg_notify: notifyBox.checked

    Kirigami.FormLayout {
        QQC2.Label {
            Kirigami.FormData.isSection: true
            Layout.maximumWidth: Kirigami.Units.gridUnit * 26
            wrapMode: Text.Wrap
            text: "Öffne in Brett & Blatt die Mutschelstube (spiele.lipponer.de › Mutschelbach › ⚙ Einstellungen) und kopiere unter „Mutschel in der KDE-Leiste“ den Verbindungscode. Das Widget wird dann ein eigenes Gerät deines Spielerpasses: Seine Mutscheln landen in deinem Dorf."
        }

        QQC2.TextField {
            id: codeField
            Kirigami.FormData.label: "Verbindungscode:"
            Layout.preferredWidth: Kirigami.Units.gridUnit * 22
            placeholderText: "bub1.…"
            echoMode: TextInput.Password
        }

        QQC2.Label {
            readonly property var parsed: Logic.Bub.readLink(codeField.text)
            text: codeField.text === "" ? "Nicht verbunden." : parsed ? (parsed.allowed ? "Code passt." : "Code passt – in deiner Klasse ist Mutschelbach gerade abgeschaltet.") : "Dieser Code passt nicht. Kopiere ihn bitte noch einmal vollständig."
            color: codeField.text !== "" && !parsed ? Kirigami.Theme.negativeTextColor : Kirigami.Theme.textColor
            wrapMode: Text.Wrap
            Layout.maximumWidth: Kirigami.Units.gridUnit * 22
        }

        QQC2.Button {
            text: "Trennen"
            icon.name: "network-disconnect"
            enabled: codeField.text !== ""
            onClicked: codeField.text = ""
        }

        QQC2.CheckBox {
            id: notifyBox
            Kirigami.FormData.label: "Meldungen:"
            text: "Neue Runden und Zettel am Schwarzen Brett melden"
        }

        QQC2.Label {
            Layout.maximumWidth: Kirigami.Units.gridUnit * 26
            wrapMode: Text.Wrap
            opacity: 0.7
            font: Kirigami.Theme.smallFont
            text: "Der Code ist der Schlüssel zu deinem Pass. Gib ihn nicht weiter. Das Widget speichert ihn in den Plasma-Einstellungen dieses Benutzers."
        }
    }
}
