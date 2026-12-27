# S515 A-286 pass 4 for cs: 875 pairs of S515_cs3_list1.txt read by eye by CD S515, 27.12. YES1 = joined among 1-420, NO2 = NOT joined among 421-875
import pathlib, re
C = pathlib.Path(__file__).parent
R = lambda s: {n for x in s.split() for n in (range(int(x.split('-')[0]), int(x.split('-')[1]) + 1) if '-' in x else [int(x)])}
YES1 = R('37 38 41 44 59 73 79 80 86 92 95-99 102 103 106 107 110 111 121 123 126 129 133-136 141-143 148 152 154 157 159 160 164-168 172 177 178 184 190-194 197 200 204 208-213 215 218 220 223 224 227-229 235 238 247 250 251 258-260 262 264 266 268-270 273 283-287 289 291 296-302 307 308 311 312 314-319 322-326 328 330 334 335 338-342 344-346 349-354 356 358-362 364 367 369 371-384 387-392 393 394-396 398-402 404-407 409 410 412 414-417 419 420')
NO2 = R('434 440 441 445 446 448 449 457 462 464 468 469 471-474 481 483 485 489 492 493 507 510 512-514 516 527 531 533 538 546 549 550 552 556 564 579 581 585 588-591 599 602 604 609-612 616-618 623 624 636 639 641 649 652 654 656 658 666 668-671 675 676 684 687 703 705 706 710 712 729 731 741 749 760 772 774 776 779 780 783 787 790-793 795 805-807 809 810 822 823 829-833 842 843 852 853 857-861 867 868')
JOIN = [x.split() for x in 'душах душу;рекл рекий рече;бывый есть;бехом есть;сущими есть;воскресшему воскреснет;ног нозе;дома дом;доме дом;домех дом;муку мука;хулящым хулити;молящеся молитеся'.split(';')]
OUT = {'муце': 'муки', 'козиях': 'кожах', 'глаголющ': 'глас', 'воскресившим': 'востав', 'хвалю': 'хвалу', 'вонь': 'вони'}   # a word that leaves its family ...
TO = {'глаголющ': 'глаголати', 'воскресившим': 'воскресити', 'хвалю': 'хвалити'}                        # ... and where it goes (else alone)
BOTH = [('веси', 'весте'), ('веси', 'весех'), ('разуме', 'разум'), ('ясте', 'ясти'), ('единою', 'един'), ('благословении', 'благословение'), ('скверна', 'скверну'), ('вина', 'вину')]   # a homonym: the word stands in this family too
def pass4(fam, fq):
    F = {i: set(x) for i, x in enumerate(fam)}; of = {w: i for i, x in F.items() for w in x}; miss = []
    def join(a, b):
        if a not in of or b not in of: miss.append(f'{a}+{b}'); return
        i, j = of[a], of[b]
        if i == j: return
        if len(F[i]) > len(F[j]): i, j = j, i
        F[j] |= F[i]
        for w in F.pop(i): of[w] = j
    for w, m in OUT.items():
        if w in of and m in of and of[w] == of[m]: F[of[w]].remove(w); n = max(F) + 1; F[n] = {w}; of[w] = n
    for l in (C / 'S515_cs3_list1.txt').read_text('utf-8').splitlines():
        n, r = l.split(' ', 1); n = int(n)
        if n in YES1 or n > 420 and n not in NO2:
            a, b = re.sub(r'\[[^\]]*\]', '', r).split(' < '); join(a.split()[1], b.split()[0])
    for ws in JOIN:
        for w in ws[:-1]: join(w, ws[-1])
    for w, m in TO.items(): join(w, m)
    return [x for x in F.values() if x], miss
def homonyms(fam):   # after everything: the second family of a word
    miss = []
    from S515_cs5 import BOTH as B5
    for w, m in BOTH + B5:
        hit = [x for x in fam if m in x]
        if not hit: miss.append((w, m)); continue
        if not any(w in x for x in fam): miss.append(w); continue
        hit[0].add(w)
    return fam, miss
