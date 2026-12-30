// This software is in the public domain under CC0 1.0 Universal plus a Grant of Patent License.
//
// Why a share or link of FileServices.get#Shares gives nothing now, for its maker and the drive's managers, who share again
// or end it; '' for one that works.
const NOTES = {
    inTrash: 'In the trash',
    notReached: 'Does not open for them now',
    makerMayNotEdit: 'Gives nothing: who shared it may no longer edit it',
    makerNotManager: 'Gives nothing: who made it no longer manages the drive'
}
const shareNote = (share) => NOTES[share.state] ? ec.l10n.localize(NOTES[share.state]) : ''

;({shareNote})
